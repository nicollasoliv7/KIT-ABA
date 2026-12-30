import { json, tokenIgual, bearer, migrarPedidosAntigos } from "./_lib/core.js";
import { montarRelatorio, relatorioCsv } from "./_lib/relatorio.js";

function autorizado(req) {
  const t = process.env.ADMIN_TOKEN;
  return t && tokenIgual(bearer(req), t);
}

export async function GET(req) {
  if (!autorizado(req)) return json({ erro: "não autorizado" }, 401);
  await migrarPedidosAntigos().catch(() => {});
  const u = new URL(req.url);
  const filtros = {
    de: u.searchParams.get("de") || "",
    ate: u.searchParams.get("ate") || "",
    pagina_compra: u.searchParams.get("pagina_compra") || "",
    pagina_entrada: u.searchParams.get("pagina_entrada") || "",
    produto: u.searchParams.get("produto") || "",
    metodo: u.searchParams.get("metodo") || "",
    status: u.searchParams.get("status") || "",
    utm_source: u.searchParams.get("utm_source") || "",
    utm_campaign: u.searchParams.get("utm_campaign") || ""
  };
  const rel = await montarRelatorio(filtros);
  if (u.searchParams.get("formato") === "csv") {
    return new Response(relatorioCsv(rel), {
      status: 200,
      headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": "attachment; filename=relatorio-kit-aba.csv" }
    });
  }
  return json(rel);
}
