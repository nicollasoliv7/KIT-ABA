import crypto from "node:crypto";
import { json, demo, pronto, total, sync, meta, ler, gravar, travar, indexar } from "./_lib/core.js";

const digitos = v => String(v || "").replace(/\D/g, "");
const txt = (v, n = 200) => String(v || "").slice(0, n);
export function cpfValido(c) {
  if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
  return [9, 10].every(n => {
    let s = 0; for (let i = 0; i < n; i++) s += c[i] * (n + 1 - i);
    return (s * 10 % 11) % 10 === +c[n];
  });
}

export async function POST(req) {
  if (!pronto()) return json({ erro: "Checkout indisponível." }, 503);
  const b = await req.json().catch(() => null);
  if (!b) return json({ erro: "Dados inválidos." }, 400);
  const ip = (req.headers.get("x-forwarded-for") || "127.0.0.1").split(",")[0].trim();
  const minuto = Math.floor(Date.now() / 60000);
  let livre = false;
  for (let i = 0; i < 8 && !livre; i++) livre = await travar(`limite:${ip}:${minuto}:${i}`, 90);
  if (!livre) return json({ erro: "Muitas tentativas. Espere um minuto." }, 429);

  // Upsell: reaproveita os dados de um pedido já pago, sem digitar de novo.
  let cliente, itens, base = null;
  const metodo = b.metodo === "cartao" ? "cartao" : "pix";
  if (b.upsellDe) {
    base = await ler("pedido:" + txt(b.upsellDe, 60));
    // No preview de teste cada função da Vercel tem memória própria: o upsell aceita o pedido simulado.
    if (demo() && process.env.VERCEL_ENV === "preview" && base?.status !== "completed") base = { status: "completed", utm: {}, cliente: { name: "Cliente Teste", email: "teste@exemplo.com", } };
    if (!base || base.status !== "completed") return json({ erro: "Pedido original não encontrado." }, 404);
    cliente = base.cliente; itens = ["upsell"];
    if (metodo === "cartao" && !cliente.cpf) return json({ erro: "Pague este item com Pix." }, 400);
  } else {
    cliente = { name: txt(b.nome).trim(), email: txt(b.email).trim().toLowerCase() };
    if (cliente.name.split(/\s+/).length < 2) return json({ erro: "Digite nome e sobrenome." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cliente.email)) return json({ erro: "Confira o e-mail." }, 400);
    // CPF só no cartão, porque a SyncPay exige. No Pix bastam nome e e-mail.
    if (metodo === "cartao") {
      cliente.cpf = digitos(b.cpf);
      if (!cpfValido(cliente.cpf)) return json({ erro: "Confira o CPF." }, 400);
    }
    itens = [["downsell", "saida"].includes(b.oferta) ? b.oferta : "kit", ...["bump1", "bump2", "bump3"].filter(k => (b.bumps || []).includes(k))];
  }
  const utm = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "src", "sck", "fbclid"])
    if (b.utm && b.utm[k]) utm[k] = txt(b.utm[k]);
  const p = { status: "pending", metodo, itens, valor: total(itens), cliente, utm: base ? base.utm : utm,
    fbp: txt(b.fbp) || base?.fbp || "", fbc: txt(b.fbc) || base?.fbc || "", vid: /^[0-9a-f]{64}$/.test(b.vid) ? b.vid : base?.vid || "", ip, ua: txt(req.headers.get("user-agent"), 512), pagina: txt(b.pagina, 500),
    criadoEm: new Date().toISOString() };
  const descricao = "Kit ABA " + itens.join("+");

  try {
    let id, pix;
    if (demo()) {
      if (b.cardToken === "card_token.recusado") return json({ erro: "Cartão recusado. Confira os dados, tente outro cartão ou pague com Pix." }, 402);
      id = crypto.randomUUID();
      if (metodo === "pix") pix = "PIX-DE-TESTE-NAO-PAGAR-" + id;
    } else if (metodo === "pix") {
      const d = await sync("/api/partner/v1/cash-in", { amount: p.valor, description: descricao, client: cliente });
      id = d.identifier; pix = d.pix_code;
    } else {
      if (!/^card_token\./.test(b.cardToken || "")) return json({ erro: "Cartão não validado." }, 400);
      const d = await sync("/api/partner/v1/credit-card", { amount: p.valor, installments: 1, description: descricao,
        card: { token: b.cardToken },
        client: { name: cliente.name, email: cliente.email, document: { type: "cpf", number: cliente.cpf } },
        device: { ip, user_agent: p.ua, page_url: p.pagina, metadata: { itens: itens.join("+") } } });
      id = d.transaction_id;
      if (!id) { // documentado: cobrança feita sem referência; o webhook chega depois. Não repetir.
        await gravar(`solto:${cliente.email}:${p.valor}`, p, 86400);
        return json({ id: null, status: "pending", valor: p.valor });
      }
    }
    await gravar("pedido:" + id, p);
    await indexar(id);
    // Os mesmos IDs do navegador, para a Meta contar uma vez só.
    await Promise.all([meta("InitiateCheckout", txt(b.eventoCheckout, 60) || "ic-" + id, p), meta("AddPaymentInfo", "api-" + id, p)])
      .catch(e => console.error("CAPI", e.message));
    return json({ id, status: "pending", valor: p.valor, itens, pix: pix || null });
  } catch (e) {
    console.error("pedido", e.message);
    if (metodo === "cartao" && e.status >= 400 && e.status < 500) return json({ erro: "Cartão recusado. Confira os dados, tente outro cartão ou pague com Pix." }, 402);
    return json({ erro: "Não foi possível gerar a cobrança. Tente de novo." }, 502);
  }
}
