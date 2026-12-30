// Lista de pedidos para conferência, sem dados pessoais. Exige Authorization: Bearer ADMIN_TOKEN.
import { json, ler, ultimos, tokenIgual, bearer } from "./_lib/core.js";
export async function GET(req) {
  const t = process.env.ADMIN_TOKEN;
  if (!t || !tokenIgual(bearer(req), t)) return json({ erro: "não autorizado" }, 401);
  const linhas = [];
  for (const id of await ultimos(200)) {
    const p = await ler("pedido:" + id);
    if (p) linhas.push({
      id, criadoEm: p.criadoEm, pagoEm: p.pagoEm || null, status: p.status, metodo: p.metodo, itens: p.itens, valor: p.valor,
      entregue: !!p.entregue, utm: p.utm, pagina_compra: p.pagina_compra || null, pagina_entrada: p.pagina_entrada || null,
      posicao: p.posicao || null, pedido_local_id: p.pedido_local_id || null, pedido_original_id: p.pedido_original_id || null
    });
  }
  return json({ pedidos: linhas });
}
