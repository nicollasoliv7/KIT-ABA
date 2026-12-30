// Webhook refund da SyncPay: sem assinatura. Confirma em GET /refunds/{code}.
import { json, demo, sync, ler, gravar, aplicarStatus, travar, processarFila } from "./_lib/core.js";
import { upsertReembolso } from "./_lib/pg.js";
import { centavos } from "./_lib/rastreio.js";

const CODE = /^rfd_[a-z0-9]{10}$/;

export async function POST(req) {
  const ip = (req.headers.get("x-forwarded-for") || "127.0.0.1").split(",")[0].trim();
  const minuto = Math.floor(Date.now() / 60000);
  let livre = false;
  for (let i = 0; i < 20 && !livre; i++) livre = await travar(`limite_rfd:${ip}:${minuto}:${i}`, 90);
  if (!livre) return json({ erro: "limite" }, 429);

  const b = await req.json().catch(() => null);
  if (!b) return json({ ok: true, teste: true });
  const code = b.code || b.data?.code;
  if (!code || b.test === true || b.event === "webhook.test") return json({ ok: true, teste: true });
  if (!CODE.test(code)) return json({ erro: "código inválido" }, 400);

  try {
    if (demo()) return json({ ok: true, demo: true });
    const d = await sync("/api/partner/v1/refunds/" + code);
    const sol = d.data || {};
    const ref = sol.transaction?.reference_id;
    const informado = b.transaction_reference_id || b.data?.transaction_reference_id;
    if (informado && ref && informado !== ref) return json({ erro: "transação divergente" }, 409);
    if (!ref) return json({ ok: true });

    const marca = `reembolso:${code}:${sol.status}`;
    if (await ler(marca)) return json({ ok: true, duplicado: true });

    await gravar("reembolso:" + code, {
      code, syncpay_id: ref, status: sol.status, valor_centavos: centavos(sol.amount), tipo: "refund"
    }, 90 * 86400);
    await upsertReembolso({ code, syncpay_id: ref, status: sol.status, valor_centavos: centavos(sol.amount), tipo: "refund" }).catch(() => {});

    if (sol.status === "processing") await aplicarStatus(ref, "refunding", { fonte: "reembolso", occurred_at: sol.approved_at || new Date().toISOString() });
    if (sol.status === "completed") await aplicarStatus(ref, "refunded", { fonte: "reembolso", refunded_at: sol.completed_at, occurred_at: sol.completed_at || new Date().toISOString() });
    if (sol.status === "rejected" || sol.status === "cancelled") {
      const p = await ler("pedido:" + ref);
      if (p && ["refunding", "refunded"].includes(p.status))
        await aplicarStatus(ref, p.ja_foi_pago || p.pagoEm ? "completed" : p.status, { fonte: "conciliacao" });
    }
    await gravar(marca, { ok: true }, 90 * 86400);
    await processarFila(10);
    return json({ ok: true });
  } catch (e) {
    console.error("reembolso", e.message);
    return json({ erro: "tente de novo" }, 500);
  }
}
