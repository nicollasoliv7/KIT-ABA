// Link do e-mail de Pix pendente: devolve o mesmo código, ou gera outro se o antigo passou de 30 min.
import crypto from "node:crypto";
import { json, demo, pronto, sync, ler, gravar, travar, acharPedido, descricaoPedido, vincularPedido, agendarLembrete } from "./_lib/core.js";

const PIX_MS = 30 * 60000;
const uuid = v => /^[0-9a-f-]{36}$/i.test(v || "");

function publico(id, p, extra = {}) {
  const pixEm = Date.parse(p.pixEm || p.criadoEm) || 0;
  const vivo = p.status === "pending" && p.pix && Date.now() - pixEm < PIX_MS;
  return {
    id: id || p.syncpay_id || null,
    pedidoLocalId: p.pedido_local_id || null,
    status: p.ja_foi_pago || p.status === "completed" ? "completed" : p.status,
    valor: p.valor,
    itens: p.itens,
    pix: vivo ? p.pix : null,
    expirado: p.status === "pending" && !vivo,
    nome: p.cliente?.name || "",
    email: p.cliente?.email || "",
    oferta: (p.itens || []).find(i => i === "kit" || i === "downsell" || i === "saida") || "kit",
    bumps: (p.itens || []).filter(i => i === "bump1" || i === "bump2" || i === "bump3"),
    ...extra
  };
}

async function achar(chave) {
  if (!uuid(chave)) return null;
  return acharPedido(chave);
}

export async function GET(req) {
  const id = new URL(req.url).searchParams.get("id") || "";
  const achado = await achar(id);
  if (!achado) return json({ erro: "não encontrado" }, 404);
  const p = achado.p;
  if (p.metodo && p.metodo !== "pix") return json({ erro: "este pedido não é Pix" }, 400);
  return json(publico(achado.id, p));
}

export async function POST(req) {
  if (!pronto()) return json({ erro: "Checkout indisponível." }, 503);
  const b = await req.json().catch(() => null);
  const chave = String(b?.id || "");
  const achado = await achar(chave);
  if (!achado) return json({ erro: "não encontrado" }, 404);
  let p = achado.p;
  let syncId = achado.id;
  if (p.ja_foi_pago || p.status === "completed") return json(publico(syncId, p));
  if (p.metodo && p.metodo !== "pix") return json({ erro: "este pedido não é Pix" }, 400);
  if ((p.itens || []).includes("upsell")) return json({ erro: "este pedido não pode ser retomado por aqui" }, 400);

  const pixEm = Date.parse(p.pixEm || p.criadoEm) || 0;
  if (p.pix && Date.now() - pixEm < PIX_MS) return json(publico(syncId, p));

  const ip = (req.headers.get("x-forwarded-for") || "127.0.0.1").split(",")[0].trim();
  const minuto = Math.floor(Date.now() / 60000);
  let livre = false;
  for (let i = 0; i < 4 && !livre; i++) livre = await travar(`limite-retomar:${ip}:${minuto}:${i}`, 90);
  if (!livre) return json({ erro: "Muitas tentativas. Espere um minuto." }, 429);

  const localId = crypto.randomUUID();
  const itens = p.itens;
  const novo = {
    ...p,
    status: "pending",
    pedido_local_id: localId,
    pedido_original_id: p.pedido_local_id || syncId || null,
    criadoEm: new Date().toISOString(),
    pix: null,
    pixEm: null,
    syncpay_id: null,
    descricao: descricaoPedido(itens, localId),
    ja_foi_pago: false
  };
  await gravar("intencao:" + localId, novo, 86400);
  await gravar("desc:" + novo.descricao, { pedido_local_id: localId }, 86400);

  try {
    let id, pix;
    if (demo()) {
      id = crypto.randomUUID();
      pix = "PIX-DE-TESTE-NAO-PAGAR-" + id;
    } else {
      const d = await sync("/api/partner/v1/cash-in", { amount: novo.valor, description: novo.descricao, client: novo.cliente });
      id = d.identifier; pix = d.pix_code;
    }
    novo.pix = pix;
    novo.pixEm = novo.criadoEm;
    await vincularPedido(id, novo);
    await agendarLembrete(id, novo, pix).catch(e => console.error("lembrete", e.message));
    return json(publico(id, novo, { novo: true }));
  } catch (e) {
    console.error("retomar", e.message);
    return json({ erro: "Não foi possível gerar um novo Pix. Tente de novo." }, 502);
  }
}
