// Postgres opcional (Neon). Falha aqui não interrompe checkout nem entrega.
import { centavos } from "./rastreio.js";

const env = process.env;
export const temPg = () => !!(env.DATABASE_URL || env.POSTGRES_URL);

function conexao() {
  return env.DATABASE_URL || env.POSTGRES_URL || "";
}

async function sql(query, params = []) {
  const cs = conexao();
  if (!cs) return null;
  let host;
  try { host = new URL(cs.replace(/^postgres(ql)?:/, "https:")).hostname; }
  catch { throw new Error("DATABASE_URL inválida"); }
  const r = await fetch("https://" + host + "/sql", {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": cs },
    body: JSON.stringify({ query, params }),
    signal: AbortSignal.timeout(4000)
  });
  if (!r.ok) throw new Error("postgres " + r.status);
  return r.json();
}

let schemaOk = false;
async function garantirSchema() {
  if (schemaOk || !temPg()) return;
  await sql(`CREATE TABLE IF NOT EXISTS pedidos (
    pedido_local_id TEXT PRIMARY KEY, syncpay_id TEXT UNIQUE, pedido_original_id TEXT, origem TEXT, status TEXT, metodo TEXT, moeda TEXT,
    valor_bruto_centavos INTEGER, valor_liquido_centavos INTEGER, valor_reembolsado_centavos INTEGER,
    criado_em TIMESTAMPTZ, pago_em TIMESTAMPTZ, reembolsado_em TIMESTAMPTZ,
    pagina_compra TEXT, pagina_entrada TEXT, pagina_primeiro_toque TEXT, posicao TEXT, cta_id TEXT,
    utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, utm_content TEXT, utm_term TEXT, utm_primeiro JSONB,
    fbclid TEXT, visitante_id TEXT, divergencia_valor BOOLEAN DEFAULT FALSE, divergencia_moeda BOOLEAN DEFAULT FALSE,
    ja_foi_pago BOOLEAN DEFAULT FALSE, chargeback BOOLEAN DEFAULT FALSE, med BOOLEAN DEFAULT FALSE, preco_estimado BOOLEAN DEFAULT FALSE,
    atualizado_em TIMESTAMPTZ DEFAULT NOW())`);
  await sql(`CREATE TABLE IF NOT EXISTS pedido_itens (
    pedido_local_id TEXT NOT NULL, sku TEXT NOT NULL, nome TEXT, tipo TEXT, quantidade INTEGER, valor_centavos INTEGER,
    PRIMARY KEY (pedido_local_id, sku))`);
  await sql(`CREATE TABLE IF NOT EXISTS eventos_syncpay (
    event_id TEXT PRIMARY KEY, tipo TEXT, syncpay_id TEXT, status TEXT, occurred_at TIMESTAMPTZ, recebido_em TIMESTAMPTZ DEFAULT NOW())`);
  await sql(`CREATE TABLE IF NOT EXISTS reembolsos (
    code TEXT PRIMARY KEY, syncpay_id TEXT, tipo TEXT, status TEXT, valor_centavos INTEGER, atualizado_em TIMESTAMPTZ DEFAULT NOW())`);
  await sql(`CREATE TABLE IF NOT EXISTS saida_eventos (
    chave TEXT PRIMARY KEY, tipo TEXT, estado TEXT, tentativas INTEGER, proxima_tentativa TIMESTAMPTZ,
    ultimo_erro TEXT, events_received INTEGER, fbtrace_id TEXT, atualizado_em TIMESTAMPTZ DEFAULT NOW())`);
  schemaOk = true;
}

export async function upsertPedido(p, syncpayId) {
  if (!temPg() || !p?.pedido_local_id) return;
  await garantirSchema();
  const utm = p.utm || {};
  const primeiro = p.atribuicao?.primeiro || {};
  await sql(`INSERT INTO pedidos (
      pedido_local_id, syncpay_id, pedido_original_id, origem, status, metodo, moeda,
      valor_bruto_centavos, valor_liquido_centavos, valor_reembolsado_centavos,
      criado_em, pago_em, reembolsado_em, pagina_compra, pagina_entrada, pagina_primeiro_toque, posicao, cta_id,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term, utm_primeiro, fbclid, visitante_id,
      divergencia_valor, divergencia_moeda, ja_foi_pago, chargeback, med, preco_estimado, atualizado_em)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24::jsonb,$25,$26,$27,$28,$29,$30,$31,$32,NOW())
    ON CONFLICT (pedido_local_id) DO UPDATE SET
      syncpay_id=EXCLUDED.syncpay_id, status=EXCLUDED.status, valor_liquido_centavos=EXCLUDED.valor_liquido_centavos,
      valor_reembolsado_centavos=EXCLUDED.valor_reembolsado_centavos, pago_em=EXCLUDED.pago_em, reembolsado_em=EXCLUDED.reembolsado_em,
      divergencia_valor=EXCLUDED.divergencia_valor, divergencia_moeda=EXCLUDED.divergencia_moeda, ja_foi_pago=EXCLUDED.ja_foi_pago,
      chargeback=EXCLUDED.chargeback, med=EXCLUDED.med, atualizado_em=NOW()`,
    [p.pedido_local_id, syncpayId || p.syncpay_id || null, p.pedido_original_id || null, p.origem || "api", p.status, p.metodo, p.moeda || "BRL",
      p.valor_centavos ?? centavos(p.valor), p.valor_liquido_centavos ?? null, p.valor_reembolsado_centavos || 0,
      p.criadoEm || null, p.pagoEm || null, p.reembolsadoEm || null, p.pagina_compra || null, p.pagina_entrada || null,
      p.pagina_primeiro_toque || null, p.posicao || null, p.cta_id || null,
      utm.utm_source || null, utm.utm_medium || null, utm.utm_campaign || null, utm.utm_content || null, utm.utm_term || null,
      JSON.stringify(primeiro), utm.fbclid || null, p.vid || null,
      !!p.divergencia_valor, !!p.divergencia_moeda, !!p.ja_foi_pago, !!p.chargeback, p.status === "med" || !!p.med,
      !!p.preco_estimado]);
  for (const linha of p.linhas || []) {
    await sql(`INSERT INTO pedido_itens (pedido_local_id, sku, nome, tipo, quantidade, valor_centavos)
      VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (pedido_local_id, sku) DO UPDATE SET nome=EXCLUDED.nome, tipo=EXCLUDED.tipo, quantidade=EXCLUDED.quantidade, valor_centavos=EXCLUDED.valor_centavos`,
      [p.pedido_local_id, linha.sku, linha.nome, linha.tipo, linha.quantidade || 1, linha.valor_centavos]);
  }
}

export async function upsertEvento(ev) {
  if (!temPg() || !ev?.event_id) return;
  await garantirSchema();
  await sql(`INSERT INTO eventos_syncpay (event_id, tipo, syncpay_id, status, occurred_at)
    VALUES ($1,$2,$3,$4,$5) ON CONFLICT (event_id) DO NOTHING`,
    [ev.event_id, ev.tipo || null, ev.syncpay_id || null, ev.status || null, ev.occurred_at || null]);
}

export async function upsertReembolso(r) {
  if (!temPg() || !r?.code) return;
  await garantirSchema();
  await sql(`INSERT INTO reembolsos (code, syncpay_id, tipo, status, valor_centavos, atualizado_em)
    VALUES ($1,$2,$3,$4,$5,NOW())
    ON CONFLICT (code) DO UPDATE SET status=EXCLUDED.status, valor_centavos=EXCLUDED.valor_centavos, atualizado_em=NOW()`,
    [r.code, r.syncpay_id || null, r.tipo || "refund", r.status || null, r.valor_centavos || 0]);
}

export async function upsertSaida(s) {
  if (!temPg() || !s?.chave) return;
  await garantirSchema();
  await sql(`INSERT INTO saida_eventos (chave, tipo, estado, tentativas, proxima_tentativa, ultimo_erro, events_received, fbtrace_id, atualizado_em)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW())
    ON CONFLICT (chave) DO UPDATE SET estado=EXCLUDED.estado, tentativas=EXCLUDED.tentativas, proxima_tentativa=EXCLUDED.proxima_tentativa,
      ultimo_erro=EXCLUDED.ultimo_erro, events_received=EXCLUDED.events_received, fbtrace_id=EXCLUDED.fbtrace_id, atualizado_em=NOW()`,
    [s.chave, s.tipo, s.estado, s.tentativas || 0, s.proxima || null, s.erro || null, s.events_received || null, s.fbtrace_id || null]);
}

export async function listarPedidosPg() {
  if (!temPg()) return null;
  await garantirSchema();
  const r = await sql("SELECT * FROM pedidos ORDER BY criado_em DESC NULLS LAST LIMIT 5000");
  const itens = await sql("SELECT * FROM pedido_itens");
  return { pedidos: r?.rows || r || [], itens: itens?.rows || itens || [] };
}
