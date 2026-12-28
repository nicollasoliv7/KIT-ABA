// Lista de pedidos para conferência, sem dados pessoais. Exige Authorization: Bearer ADMIN_TOKEN.
import { json, ler, ultimos } from "./_lib/core.js";
export async function GET(req) {
  const t = process.env.ADMIN_TOKEN;
  if (!t || req.headers.get("authorization") !== "Bearer " + t) return json({ erro: "não autorizado" }, 401);
  const linhas = [];
  for (const id of await ultimos(200)) {
    const p = await ler("pedido:" + id);
    if (p) linhas.push({ id, criadoEm: p.criadoEm, pagoEm: p.pagoEm || null, status: p.status, metodo: p.metodo, itens: p.itens, valor: p.valor, entregue: !!p.entregue, utm: p.utm });
  }
  return json({ pedidos: linhas });
}
