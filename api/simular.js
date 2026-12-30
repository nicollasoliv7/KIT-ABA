// Só no modo teste (sem credenciais e fora de produção): finge que o pagamento caiu.
import { json, demo, aplicarStatus, processarFila, acharPedido } from "./_lib/core.js";
export async function POST(req) {
  if (!demo()) return json({ erro: "indisponível" }, 404);
  const { id } = await req.json();
  const achado = await acharPedido(String(id));
  const syncId = achado?.id || String(id);
  const p = await aplicarStatus(syncId, "completed", { fonte: "simular", paid_at: new Date().toISOString() });
  if (p) await processarFila(10);
  return p ? json({ status: p.status }) : json({ erro: "não encontrado" }, 404);
}
