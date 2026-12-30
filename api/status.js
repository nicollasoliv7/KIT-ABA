import { json, demo, ler, aplicarStatus, acharPedido, conciliarLista, consultaIndividualRara, processarFila } from "./_lib/core.js";

export async function GET(req) {
  const u = new URL(req.url);
  const id = u.searchParams.get("id") || "";
  const local = u.searchParams.get("local") || "";
  const chave = id || local;
  if (!/^[0-9a-f-]{36}$/i.test(chave)) return json({ erro: "id inválido" }, 400);

  let achado = await acharPedido(chave);
  if (!achado && id) {
    const p = await ler("pedido:" + id);
    if (p) achado = { id, p };
  }
  if (!achado) return json({ erro: "não encontrado" }, 404);

  let p = achado.p;
  let syncId = achado.id;

  try {
    if (!demo() && p.status === "pending") {
      const criado = Date.parse(p.criadoEm) || 0;
      if (Date.now() - criado > 10000) await conciliarLista({ dias: 2 }).catch(e => console.error("conciliar", e.message));
      achado = await acharPedido(chave) || achado;
      p = achado.p; syncId = achado.id || syncId;
      if (p.status === "pending" && syncId && Date.now() - criado > 5 * 60000) {
        const t = await consultaIndividualRara(syncId).catch(() => null);
        if (t?.status) p = await aplicarStatus(syncId, t.status, { ...t, fonte: "consulta" }) || p;
      }
    }
    if (syncId && p.status === "completed" && !p.entregue) await processarFila(5);
    if (syncId) p = await ler("pedido:" + syncId) || p;
  } catch (e) {
    console.error("status", e.message);
    if (syncId) p = await ler("pedido:" + syncId) || p;
  }

  return json({
    status: p.status,
    valor: p.valor,
    itens: p.itens,
    id: syncId || null,
    pedidoLocalId: p.pedido_local_id || null
  });
}
