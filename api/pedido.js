import crypto from "node:crypto";
import { json, demo, pronto, total, sync, meta, ler, gravar, travar, linhasDe, descricaoPedido, idCartao, vincularPedido, completarPedidoBase, processarFila, agendarLembrete } from "./_lib/core.js";
import { lerCookies, paginaHttps, txtLimitado } from "./_lib/rastreio.js";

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

  let cliente, itens, base = null;
  const metodo = b.metodo === "cartao" ? "cartao" : "pix";
  if (b.upsellDe) {
    const chave = txt(b.upsellDe, 60);
    base = await ler("pedido:" + chave);
    if (!base) {
      const mapa = await ler("mapa_local:" + chave);
      if (mapa?.syncpay_id) base = await ler("pedido:" + mapa.syncpay_id);
    }
    if (demo() && process.env.VERCEL_ENV === "preview" && base?.status !== "completed") base = { status: "completed", utm: {}, cliente: { name: "Cliente Teste", email: "teste@exemplo.com" }, ja_foi_pago: true };
    if (!base || (base.status !== "completed" && !base.ja_foi_pago)) return json({ erro: "Pedido original não encontrado." }, 404);
    cliente = base.cliente; itens = ["upsell"];
    if (metodo === "cartao" && !cliente.cpf) return json({ erro: "Pague este item com Pix." }, 400);
  } else {
    cliente = { name: txt(b.nome).trim(), email: txt(b.email).trim().toLowerCase() };
    if (cliente.name.split(/\s+/).length < 2) return json({ erro: "Digite nome e sobrenome." }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cliente.email)) return json({ erro: "Confira o e-mail." }, 400);
    if (metodo === "cartao") {
      cliente.cpf = digitos(b.cpf);
      if (!cpfValido(cliente.cpf)) return json({ erro: "Confira o CPF." }, 400);
    }
    itens = [["downsell", "saida"].includes(b.oferta) ? b.oferta : "kit", ...["bump1", "bump2", "bump3"].filter(k => (b.bumps || []).includes(k))];
  }

  const cookies = lerCookies(req);
  const rast = await completarPedidoBase(b, req, {
    cookies,
    utm: base ? (base.utm || {}) : undefined,
    fbp: base ? (txtLimitado(b.fbp, 1000).ok && b.fbp ? b.fbp : base.fbp || "") : undefined,
    fbc: base ? (txtLimitado(b.fbc, 1000).ok && b.fbc ? b.fbc : base.fbc || "") : undefined
  });
  if (base) {
    rast.ctx.pagina_entrada = base.pagina_entrada || rast.ctx.pagina_entrada;
    rast.ctx.pagina_primeiro_toque = base.pagina_primeiro_toque || rast.ctx.pagina_primeiro_toque;
    rast.ctx.posicao = "upsell_modal";
    if (!rast.fbp) rast.fbp = base.fbp || "";
    if (!rast.fbc) rast.fbc = base.fbc || "";
  }
  const localId = crypto.randomUUID();
  const pagina = typeof b.pagina === "string" ? b.pagina.slice(0, 2000) : "";
  const p = {
    status: "pending", metodo, itens, valor: total(itens), valor_centavos: Math.round(total(itens) * 100),
    moeda: "BRL", cliente, utm: rast.utm, fbp: rast.fbp, fbc: rast.fbc,
    vid: /^[0-9a-f]{64}$/.test(b.vid) ? b.vid : base?.vid || "",
    ip, ua: txt(req.headers.get("user-agent"), 512), pagina,
    criadoEm: new Date().toISOString(),
    pedido_local_id: localId,
    pedido_original_id: base ? (base.pedido_local_id || txt(b.upsellDe, 60)) : null,
    linhas: linhasDe(itens),
    pagina_compra: base ? (rast.ctx.pagina_compra === "desconhecida" ? "upsell" : rast.ctx.pagina_compra) : rast.ctx.pagina_compra,
    pagina_entrada: rast.ctx.pagina_entrada,
    pagina_primeiro_toque: rast.ctx.pagina_primeiro_toque,
    posicao: rast.ctx.posicao,
    cta_id: rast.ctx.cta_id,
    atribuicao: base?.atribuicao || b.atribuicao || { ultimo: { utm: rast.utm } },
    origem: "api",
    descartes_rastreio: rast.descartes,
    descricao: ""
  };
  p.descricao = descricaoPedido(itens, localId);
  await gravar("intencao:" + localId, p, 86400);
  await gravar("desc:" + p.descricao, { pedido_local_id: localId }, 86400);

  try {
    let id, pix;
    if (demo()) {
      if (b.cardToken === "card_token.recusado") return json({ erro: "Cartão recusado. Confira os dados, tente outro cartão ou pague com Pix." }, 402);
      id = crypto.randomUUID();
      if (metodo === "pix") pix = "PIX-DE-TESTE-NAO-PAGAR-" + id;
    } else if (metodo === "pix") {
      const d = await sync("/api/partner/v1/cash-in", { amount: p.valor, description: p.descricao, client: cliente });
      id = d.identifier; pix = d.pix_code;
    } else {
      if (!/^card_token\./.test(b.cardToken || "")) return json({ erro: "Cartão não validado." }, 400);
      const metadata = { itens: itens.join("+"), pedido_local_id: localId, pagina: p.pagina_compra };
      const d = await sync("/api/partner/v1/credit-card", { amount: p.valor, installments: 1, description: p.descricao,
        card: { token: b.cardToken },
        client: { name: cliente.name, email: cliente.email, document: { type: "cpf", number: cliente.cpf } },
        device: { ip, user_agent: p.ua, page_url: paginaHttps(p.pagina), metadata } });
      id = idCartao(d);
      if (!id) {
        await gravar(`solto:${cliente.email}:${p.valor}`, p, 86400);
        await gravar("incerto:" + localId, p, 86400);
        return json({ id: null, pedidoLocalId: localId, status: "pending", valor: p.valor, itens });
      }
    }
    if (pix) { p.pix = pix; p.pixEm = p.criadoEm; }
    await vincularPedido(id, p);
    // Pix do kit (não do upsell): 3 lembretes se ainda não pagou. Falha aqui não atrapalha a compra.
    if (metodo === "pix" && !b.upsellDe) await agendarLembrete(id, p, pix).catch(e => console.error("lembrete", e.message));
    await Promise.all([
      meta("InitiateCheckout", txt(b.eventoCheckout, 60) || "ic-" + id, p).catch(e => console.error("CAPI", e.message)),
      meta("AddPaymentInfo", "api-" + id, p).catch(e => console.error("CAPI", e.message))
    ]);
    await processarFila(5).catch(() => {});
    return json({ id, pedidoLocalId: localId, status: "pending", valor: p.valor, itens, pix: pix || null });
  } catch (e) {
    console.error("pedido", e.message);
    await gravar("incerto:" + localId, p, 86400);
    if (metodo === "cartao" && e.status >= 400 && e.status < 500) return json({ erro: "Cartão recusado. Confira os dados, tente outro cartão ou pague com Pix." }, 402);
    return json({ erro: "Não foi possível gerar a cobrança. Tente de novo.", pedidoLocalId: localId }, 502);
  }
}
