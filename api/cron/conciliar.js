import { json, tokenIgual, bearer, conciliarLista, processarFila, migrarPedidosAntigos, demo } from "../_lib/core.js";

function autorizado(req) {
  const cron = process.env.CRON_SECRET;
  const admin = process.env.ADMIN_TOKEN;
  const tok = bearer(req);
  return (cron && tokenIgual(tok, cron)) || (admin && tokenIgual(tok, admin));
}

export async function GET(req) { return POST(req); }
export async function POST(req) {
  if (!autorizado(req)) return json({ erro: "não autorizado" }, 401);
  if (demo()) return json({ ok: true, demo: true });
  const recente = await conciliarLista({ dias: 2 });
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const marca = await (await import("../_lib/store.js")).ler("conciliar_estorno_dia");
  let estornos = null;
  if (marca?.dia !== hoje) {
    estornos = [];
    const ymd = d => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    for (let i = 0; i < 3; i++) {
      const fim = new Date(Date.now() - i * 31 * 86400000);
      const ini = new Date(fim.getTime() - 30 * 86400000);
      estornos.push(await conciliarLista({
        start: ymd(ini), end: ymd(fim),
        status: "refunding,refunded,med,chargeback"
      }).catch(e => ({ erro: e.message })));
    }
    await (await import("../_lib/store.js")).gravar("conciliar_estorno_dia", { dia: hoje }, 2 * 86400);
  }
  await processarFila(50);
  const migrados = await migrarPedidosAntigos();
  return json({ ok: true, recente, estornos, migrados });
}
