// Cadastre na SyncPay um webhook do evento "transaction" apontando para /api/webhook.
import crypto from "node:crypto";
import { json, ler, gravar, aplicarStatus, correlacionar, processarFila } from "./_lib/core.js";
import { lpush } from "./_lib/store.js";
import { upsertEvento } from "./_lib/pg.js";

export function assinaturaValida(corpo, cabecalho, segredo, agora = Date.now() / 1000) {
  const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(cabecalho || "");
  if (!m || !segredo || Math.abs(agora - +m[1]) > 300) return false;
  const esperado = crypto.createHmac("sha256", segredo).update(m[1] + "." + corpo).digest();
  try { return crypto.timingSafeEqual(esperado, Buffer.from(m[2], "hex")); }
  catch { return false; }
}

export async function POST(req) {
  const corpo = await req.text();
  if (!assinaturaValida(corpo, req.headers.get("x-syncpay-signature"), process.env.SYNCPAY_WEBHOOK_SECRET))
    return json({ erro: "assinatura inválida" }, 401);
  let ev;
  try { ev = JSON.parse(corpo); }
  catch { return json({ erro: "json inválido" }, 400); }

  if (ev.event === "webhook.test" || ev.test === true) return json({ ok: true, teste: true });
  if (ev.event && !["transaction.created", "transaction.updated"].includes(ev.event)) return json({ ok: true });

  const eventId = ev.event_id;
  if (eventId) {
    const visto = await ler("syncpay_evento:" + eventId);
    if (visto?.processado) return json({ ok: true, duplicado: true });
  }

  const t = ev.transaction || {}, idRef = t.reference_id;
  try {
    const id = await correlacionar(t, ev.customer);
    if (!id || !await ler("pedido:" + id)) {
      const kit = String(t.description || "").startsWith("Kit ABA");
      if (kit && idRef) {
        await gravar("webhook_pendente:" + idRef, {
          status: t.status, amount: t.amount, currency: t.currency, net_amount: t.net_amount,
          paid_at: t.paid_at, refunded_at: t.refunded_at, occurred_at: ev.occurred_at,
          tracking: ev.tracking || null, description: t.description, primeiro: ev.event === "transaction.created"
        }, 86400);
        return json({ erro: "pedido ainda não gravado" }, 503);
      }
      await lpush("nao_conciliadas", { reference_id: idRef || null, status: t.status || null, amount: t.amount ?? null, em: new Date().toISOString() });
      if (eventId) await gravar("syncpay_evento:" + eventId, { processado: true, ignorado: true }, 90 * 86400);
      return json({ ok: true });
    }

    const antes = await ler("pedido:" + id);
    const p = await aplicarStatus(id, t.status, {
      amount: t.amount, currency: t.currency, net_amount: t.net_amount,
      paid_at: t.paid_at, refunded_at: t.refunded_at, occurred_at: ev.occurred_at,
      tracking: ev.tracking || null, fonte: "webhook",
      primeiro: !antes?.ultimo_evento_em && !antes?.ja_foi_pago
    });
    await processarFila(10);
    if (eventId) {
      await gravar("syncpay_evento:" + eventId, { processado: true, syncpay_id: id, status: t.status }, 90 * 86400);
      await upsertEvento({ event_id: eventId, tipo: ev.event, syncpay_id: id, status: t.status, occurred_at: ev.occurred_at }).catch(() => {});
    }
    return json({ ok: true, status: p?.status });
  } catch (e) {
    console.error("webhook", e.message);
    return json({ erro: "tente de novo" }, 500);
  }
}
