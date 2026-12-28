// Só no modo teste (sem credenciais e fora de produção): finge que o pagamento caiu.
import { json, demo, aplicarStatus } from "./_lib/core.js";
export async function POST(req) {
  if (!demo()) return json({ erro: "indisponível" }, 404);
  const { id } = await req.json();
  const p = await aplicarStatus(String(id), "completed");
  return p ? json({ status: p.status }) : json({ erro: "não encontrado" }, 404);
}
