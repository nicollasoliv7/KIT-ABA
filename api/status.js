import { json, demo, sync, ler, aplicarStatus } from "./_lib/core.js";
export async function GET(req) {
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ erro: "id inválido" }, 400);
  let p = await ler("pedido:" + id);
  if (!p) return json({ erro: "não encontrado" }, 404);
  try {
    if (!demo() && (p.status === "pending" || (p.status === "completed" && !p.entregue))) {
      const d = await sync("/api/partner/v2/transactions/" + id);
      p = await aplicarStatus(id, d.data.transaction.status);
    }
  } catch (e) { console.error("status", e.message); p = await ler("pedido:" + id) || p; }
  return json({ status: p.status, valor: p.valor, itens: p.itens });
}
