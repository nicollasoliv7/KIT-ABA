// Cadastre na SyncPay um webhook do evento "transaction" apontando para /api/webhook.
import crypto from "node:crypto";
import { json, ler, gravar, apagar, indexar, aplicarStatus } from "./_lib/core.js";

export function assinaturaValida(corpo, cabecalho, segredo, agora = Date.now() / 1000) {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(cabecalho || "");
  if (!m || !segredo || Math.abs(agora - +m[1]) > 300) return false;
  const esperado = crypto.createHmac("sha256", segredo).update(m[1] + "." + corpo).digest();
  return crypto.timingSafeEqual(esperado, Buffer.from(m[2], "hex"));
}

export async function POST(req) {
  const corpo = await req.text();
  if (!assinaturaValida(corpo, req.headers.get("x-syncpay-signature"), process.env.SYNCPAY_WEBHOOK_SECRET))
    return json({ erro: "assinatura inválida" }, 401);
  const ev = JSON.parse(corpo), t = ev.transaction || {}, id = t.reference_id;
  if (!id) return json({ ok: true });
  try {
    if (!await ler("pedido:" + id) && ev.customer?.email) { // cartão que voltou sem referência
      const chave = `solto:${ev.customer.email.toLowerCase()}:${Number(t.amount)}`, solto = await ler(chave);
      if (solto) { await gravar("pedido:" + id, solto); await indexar(id); await apagar(chave); }
    }
    await aplicarStatus(id, t.status);
    return json({ ok: true });
  } catch (e) {
    console.error("webhook", e.message);
    return json({ erro: "tente de novo" }, 500); // a SyncPay reenvia
  }
}
