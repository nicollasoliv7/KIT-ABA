// Regras comuns do checkout SyncPay. Segredos só em variáveis de ambiente.
import crypto from "node:crypto";
import { ler, gravar, travar, apagar, indexar, ultimos, incr, comTrava, lpush, lrange, zadd, zrange, DIAS_90, temStore } from "./store.js";
import { sanitizarUtm, sanitizarIdMeta, montarFbc, sanitizarContexto, urlFonteEvento, paginaHttps, centavos, reais, paginaDaUrl } from "./rastreio.js";
import { upsertPedido, upsertEvento, upsertSaida } from "./pg.js";

export { ler, gravar, travar, apagar, indexar, ultimos, DIAS_90, temStore };
export { tokenIgual, bearer } from "./rastreio.js";

const env = process.env;
export const SYNC = "https://api.syncpayments.com.br";
export const demo = () => !env.SYNCPAY_CLIENT_ID && env.VERCEL_ENV !== "production" && (env.VERCEL_ENV === "preview" || env.CHECKOUT_DEMO === "1");
export const pronto = () => demo() || !!(env.SYNCPAY_CLIENT_ID && env.SYNCPAY_CLIENT_SECRET && temStore() &&
  env.SYNCPAY_WEBHOOK_SECRET && env.RESEND_API_KEY && env.EMAIL_FROM && env.LINK_KIT && env.LINK_BUMP1 && env.LINK_BUMP2 && env.LINK_BUMP3 && env.LINK_UPSELL);

export const PRODUTOS = {
  kit:    { nome: "Painel e Documentos para Terapia ABA", valor: 37, link: "LINK_KIT" },
  downsell: { nome: "Kit ABA - Condição especial", valor: 27, link: "LINK_KIT" },
  saida:  { nome: "Kit ABA - Última condição", valor: 19, link: "LINK_KIT" },
  bump1:  { nome: "Planilhas de gráficos e acompanhamento", valor: 10, link: "LINK_BUMP1" },
  bump2:  { nome: "Organização da rotina do terapeuta", valor: 10, link: "LINK_BUMP2" },
  bump3:  { nome: "Textos prontos para família e escola", valor: 10, link: "LINK_BUMP3" },
  upsell: { nome: "Biblioteca de Programas de Ensino", valor: 27, link: "LINK_UPSELL" }
};
export const total = itens => Math.round(itens.reduce((s, i) => s + PRODUTOS[i].valor * 100, 0)) / 100;
export const json = (dados, status = 200) => Response.json(dados, { status, headers: { "Cache-Control": "no-store" } });

const PRINCIPAIS = ["kit", "downsell", "saida", "upsell"];
const FINAIS_PAGOS = ["completed", "refunding", "refunded", "chargeback", "med"];
const FALHAS = ["failed", "refused", "three_ds_failed"];
const BLOQUEIA_ENTREGA = ["refunding", "refunded", "chargeback", "med"];
const NAO_REBAIXA = ["refunded", "chargeback"];

export function linhasDe(itens, estimado = false) {
  return itens.map(sku => ({
    sku,
    nome: PRODUTOS[sku].nome,
    tipo: sku === "upsell" ? "upsell" : PRINCIPAIS.includes(sku) ? "principal" : "bump",
    quantidade: 1,
    valor_centavos: PRODUTOS[sku].valor * 100,
    preco_estimado: estimado || undefined
  }));
}

export function descricaoPedido(itens, localId) {
  return "Kit ABA " + itens.join("+") + " | " + localId;
}

export function idCartao(d) {
  return d?.data?.transaction_id ?? d?.transaction_id ?? null;
}

/* ---------- SyncPay ---------- */
let tk = { v: "", ate: 0 };
async function token() {
  if (tk.v && Date.now() < tk.ate) return tk.v;
  const r = await fetch(SYNC + "/api/partner/v1/auth-token", { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ client_id: env.SYNCPAY_CLIENT_ID, client_secret: env.SYNCPAY_CLIENT_SECRET }) });
  if (!r.ok) throw new Error("SyncPay auth " + r.status);
  const d = await r.json();
  tk = { v: d.access_token, ate: Date.now() + (d.expires_in - 120) * 1000 };
  return tk.v;
}
export async function sync(caminho, corpo) {
  const r = await fetch(SYNC + caminho, { method: corpo ? "POST" : "GET", body: corpo && JSON.stringify(corpo),
    headers: { Authorization: "Bearer " + await token(), Accept: "application/json", "Content-Type": "application/json" } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error("SyncPay " + r.status + " " + (d.message || "")); e.status = r.status; throw e; }
  return d;
}

/* ---------- Meta: API de Conversões (mesmo event_id do pixel, para não contar duas vezes) ---------- */
const hash = v => crypto.createHash("sha256").update(v).digest("hex");
function nomeHash(nome) {
  const nomes = String(nome || "").toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, "").trim().split(/\s+/).filter(Boolean);
  const ud = {};
  if (nomes[0]) ud.fn = [hash(nomes[0])];
  if (nomes.length > 1) ud.ln = [hash(nomes[nomes.length - 1])];
  return ud;
}
function podeEnviarCapi() {
  if (demo() || !env.META_CAPI_TOKEN || !env.META_PIXEL_ID) return false;
  if (env.VERCEL_ENV === "production" && env.META_TEST_CODE) return false;
  if (env.VERCEL_ENV === "preview" && !env.META_TEST_CODE) return false;
  return true;
}
export async function meta(evento, id, p, quando) {
  if (!podeEnviarCapi()) return { ok: false, pulado: true };
  if (p.divergencia_moeda) return { ok: false, pulado: true, motivo: "moeda" };
  const quandoMs = Date.parse(quando) || Date.now();
  if (evento === "Purchase" && Date.now() - quandoMs > 7 * 86400 * 1000)
    return { ok: false, expirado: true };
  const linhas = p.linhas && p.linhas.length ? p.linhas : linhasDe(p.itens || [], true);
  const user_data = {
    ...nomeHash(p.cliente?.name),
    country: [hash("br")],
    client_ip_address: p.ip || undefined,
    client_user_agent: p.ua || undefined
  };
  if (p.cliente?.email) user_data.em = [hash(p.cliente.email)];
  if (p.vid) user_data.external_id = [p.vid];
  if (p.fbp) user_data.fbp = p.fbp;
  if (p.fbc) user_data.fbc = p.fbc;
  const custom_data = {
    currency: "BRL",
    value: p.valor,
    content_ids: p.itens,
    content_type: "product",
    num_items: (p.itens || []).length,
    contents: linhas.map(l => ({ id: l.sku, quantity: l.quantidade || 1, item_price: reais(l.valor_centavos) }))
  };
  if (evento === "Purchase") custom_data.order_id = id;
  if (p.pagina_compra) custom_data.pagina_compra = p.pagina_compra;
  if (p.pagina_entrada) custom_data.pagina_entrada = p.pagina_entrada;
  const corpo = { data: [{ event_name: evento, event_time: Math.floor(quandoMs / 1000), event_id: id, action_source: "website",
    event_source_url: urlFonteEvento(p.pagina), user_data, custom_data }] };
  if (env.VERCEL_ENV !== "production" && env.META_TEST_CODE) corpo.test_event_code = env.META_TEST_CODE;
  const r = await fetch(`https://graph.facebook.com/${env.META_API_VERSION || "v23.0"}/${env.META_PIXEL_ID}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.META_CAPI_TOKEN },
    body: JSON.stringify(corpo),
    signal: AbortSignal.timeout(4000)
  });
  const resp = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error("CAPI " + r.status);
    e.status = r.status;
    e.fbtrace_id = resp.fbtrace_id;
    throw e;
  }
  return { ok: true, events_received: resp.events_received, fbtrace_id: resp.fbtrace_id };
}

/* ---------- Entrega por e-mail (Resend) ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
async function entregar(id, p) {
  if (demo()) return;
  const lista = p.itens.map(i => {
    const url = env[PRODUTOS[i].link];
    if (!url) throw new Error("falta " + PRODUTOS[i].link);
    const rotulo = PRODUTOS[i].link === "LINK_KIT" ? "Abrir meu painel do Kit ABA" : PRODUTOS[i].nome;
    return `<li><a href="${esc(url)}">${esc(rotulo)}</a></li>`;
  }).join("");
  const r = await fetch("https://api.resend.com/emails", { method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "entrega-" + id },
    body: JSON.stringify({ from: env.EMAIL_FROM, to: [p.cliente.email], reply_to: env.EMAIL_SUPORTE || undefined,
      subject: "Seu painel do Kit ABA está liberado",
      html: `<p>Olá, ${esc(p.cliente.name.split(" ")[0])}. Pagamento confirmado.</p><ul>${lista}</ul><p>O painel abre no celular ou no computador; na primeira vez ele pergunta o seu nome. Guarde este e-mail para voltar.</p><p>Você tem 7 dias de garantia: se não servir, responda este e-mail.</p><p>Depois de usar, responda este e-mail contando em uma frase o que achou. Se puder, diga se podemos publicar sua mensagem com seu primeiro nome e profissão.</p>` }) });
  if (!r.ok) throw new Error("e-mail " + r.status);
}

/* ---------- Fila persistente (CAPI, entrega, analítico) ---------- */
export async function enfileirar(tipo, chave, extra = {}) {
  const atual = await ler("fila:" + chave);
  if (atual?.estado === "enviado" || atual?.estado === "cancelado") return atual;
  const item = { tipo, chave, estado: "pendente", tentativas: atual?.tentativas || 0, proxima: Date.now(), ...extra };
  await gravar("fila:" + chave, item, DIAS_90);
  await zadd("fila_saida", item.proxima, chave);
  await upsertSaida(item).catch(() => {});
  return item;
}

async function marcarFila(chave, patch) {
  const item = { ...(await ler("fila:" + chave) || { chave }), ...patch };
  await gravar("fila:" + chave, item, DIAS_90);
  await upsertSaida(item).catch(() => {});
  return item;
}

export async function processarFila(limite = 20) {
  const ids = await zrange("fila_saida", 200);
  let n = 0;
  for (const chave of ids) {
    if (n >= limite) break;
    const item = await ler("fila:" + chave);
    if (!item || item.estado === "enviado" || item.estado === "cancelado") continue;
    if (item.proxima && item.proxima > Date.now()) continue;
    n++;
    try {
      if (item.tipo === "capi_purchase") await processarCapi(item);
      else if (item.tipo === "entrega") await processarEntrega(item);
      else if (item.tipo === "analitico") await processarAnalitico(item);
    } catch (e) {
      console.error("fila", item.tipo, e.message);
    }
  }
}

async function processarCapi(item) {
  const id = item.pedidoId;
  if (await ler("capi:" + id)) { await marcarFila(item.chave, { estado: "enviado" }); return; }
  const p = await ler("pedido:" + id);
  if (!p) return;
  if (["refunded", "chargeback"].includes(p.status) && !p.capi_enviado) {
    await marcarFila(item.chave, { estado: "cancelado" });
    return;
  }
  if (!p.ja_foi_pago && p.status !== "completed") return;
  if (!await travar("capi_lock:" + id, 30)) return;
  try {
    if (await ler("capi:" + id)) { await marcarFila(item.chave, { estado: "enviado" }); return; }
    const r = await meta("Purchase", id, p, p.pagoEm);
    if (r.expirado) { await marcarFila(item.chave, { estado: "expirado" }); return; }
    if (r.pulado) {
      await marcarFila(item.chave, { estado: r.motivo === "moeda" ? "revisao" : (demo() ? "pulado" : "pendente"), proxima: Date.now() + 60000 });
      return;
    }
    if (r.ok) {
      await gravar("capi:" + id, { em: new Date().toISOString() }, DIAS_90);
      p.capi_enviado = true;
      await gravar("pedido:" + id, p);
      await marcarFila(item.chave, { estado: "enviado", events_received: r.events_received, fbtrace_id: r.fbtrace_id });
    }
  } catch (e) {
    const tentativas = (item.tentativas || 0) + 1;
    const permanente = e.status >= 400 && e.status < 500 && e.status !== 429;
    await marcarFila(item.chave, {
      estado: permanente ? "falha" : "pendente",
      tentativas,
      proxima: Date.now() + Math.min(3600000, 15000 * 2 ** Math.min(tentativas, 8)),
      erro: "capi " + (e.status || e.message)
    });
    await zadd("fila_saida", Date.now() + 15000, item.chave);
  } finally {
    await apagar("capi_lock:" + id);
  }
}

async function processarEntrega(item) {
  const id = item.pedidoId;
  const p = await ler("pedido:" + id);
  if (!p || p.entregue) { await marcarFila(item.chave, { estado: "enviado" }); return; }
  if (BLOQUEIA_ENTREGA.includes(p.status) || p.status !== "completed") {
    await marcarFila(item.chave, { estado: BLOQUEIA_ENTREGA.includes(p.status) ? "suspenso" : "pendente" });
    return;
  }
  if (!await travar("entrega:" + id, 120)) return;
  try {
    await entregar(id, p);
    p.entregue = true;
    await gravar("pedido:" + id, p);
    await marcarFila(item.chave, { estado: "enviado" });
  } catch (e) {
    await marcarFila(item.chave, { estado: "pendente", tentativas: (item.tentativas || 0) + 1, proxima: Date.now() + 30000, erro: "entrega" });
    throw e;
  } finally { await apagar("entrega:" + id); }
}

async function processarAnalitico(item) {
  const p = await ler("pedido:" + item.pedidoId) || await ler("intencao:" + item.localId);
  if (!p) return;
  await gravarAnalitico(item.pedidoId, p);
  try { await upsertPedido(p, item.pedidoId); }
  catch (e) { console.error("pg", e.message); }
  await marcarFila(item.chave, { estado: "enviado" });
}

export async function gravarAnalitico(id, p) {
  const rec = {
    pedido_local_id: p.pedido_local_id || id,
    syncpay_id: id,
    pedido_original_id: p.pedido_original_id || null,
    status: p.status,
    metodo: p.metodo,
    moeda: p.moeda || "BRL",
    valor_centavos: p.valor_centavos ?? centavos(p.valor),
    valor_liquido_centavos: p.valor_liquido_centavos ?? null,
    valor_reembolsado_centavos: p.valor_reembolsado_centavos || 0,
    criadoEm: p.criadoEm,
    pagoEm: p.pagoEm || null,
    reembolsadoEm: p.reembolsadoEm || null,
    pagina_compra: p.pagina_compra || "desconhecida",
    pagina_entrada: p.pagina_entrada || "desconhecida",
    pagina_primeiro_toque: p.pagina_primeiro_toque || "desconhecida",
    posicao: p.posicao || "cta",
    cta_id: p.cta_id || "",
    utm: p.utm || {},
    atribuicao: p.atribuicao || null,
    itens: p.itens,
    linhas: p.linhas || linhasDe(p.itens || [], true),
    ja_foi_pago: !!p.ja_foi_pago,
    chargeback: !!p.chargeback,
    med: p.status === "med" || !!p.med,
    divergencia_valor: !!p.divergencia_valor,
    divergencia_moeda: !!p.divergencia_moeda,
    preco_estimado: !!p.preco_estimado,
    entregue: !!p.entregue,
    capi_enviado: !!p.capi_enviado
  };
  await gravar("analitico:" + rec.pedido_local_id, rec, DIAS_90);
  await zadd("analiticos", Date.parse(p.criadoEm) || Date.now(), rec.pedido_local_id);
}

/* ---------- Localizar e vincular pedido ---------- */
export async function acharPedido(id) {
  if (!id) return null;
  let p = await ler("pedido:" + id);
  if (p) return { id, p };
  const mapa = await ler("mapa_local:" + id);
  if (mapa?.syncpay_id) {
    p = await ler("pedido:" + mapa.syncpay_id);
    if (p) return { id: mapa.syncpay_id, p };
  }
  const intent = await ler("intencao:" + id);
  if (intent?.syncpay_id) {
    p = await ler("pedido:" + intent.syncpay_id);
    if (p) return { id: intent.syncpay_id, p };
  }
  return intent ? { id: null, p: intent, local: true } : null;
}

export async function vincularPedido(syncpayId, p) {
  p.syncpay_id = syncpayId;
  await gravar("pedido:" + syncpayId, p);
  await indexar(syncpayId);
  if (p.pedido_local_id) {
    await gravar("mapa_local:" + p.pedido_local_id, { syncpay_id: syncpayId }, DIAS_90);
    await gravar("intencao:" + p.pedido_local_id, { ...p, syncpay_id: syncpayId }, DIAS_90);
  }
  if (p.descricao) await gravar("desc:" + p.descricao, { syncpay_id: syncpayId, pedido_local_id: p.pedido_local_id }, DIAS_90);
  const pend = await ler("webhook_pendente:" + syncpayId);
  if (pend) {
    await aplicarStatus(syncpayId, pend.status, pend);
    await apagar("webhook_pendente:" + syncpayId);
  }
  await gravarAnalitico(syncpayId, p).catch(() => {});
  await enfileirar("analitico", "an:" + (p.pedido_local_id || syncpayId), { pedidoId: syncpayId, localId: p.pedido_local_id });
  await processarFila(5).catch(() => {});
  return p;
}

export async function correlacionar(t, customer) {
  const id = t.reference_id;
  if (id && await ler("pedido:" + id)) return id;
  const desc = typeof t.description === "string" ? t.description : "";
  if (desc) {
    const mapa = await ler("desc:" + desc);
    if (mapa?.pedido_local_id) {
      const intent = await ler("intencao:" + mapa.pedido_local_id);
      if (intent && id) { await vincularPedido(id, intent); return id; }
    }
    const m = /\| ([0-9a-f-]{36})$/i.exec(desc);
    if (m) {
      const intent = await ler("intencao:" + m[1]);
      if (intent && id) { await vincularPedido(id, intent); return id; }
    }
  }
  // Pedidos antigos: e-mail + valor, só com uma correspondência.
  if (customer?.email && t.amount != null) {
    const chave = `solto:${String(customer.email).toLowerCase()}:${Number(t.amount)}`;
    const solto = await ler(chave);
    if (solto && id) { await vincularPedido(id, solto); await apagar(chave); return id; }
    const ids = await ultimos(200);
    const hits = [];
    for (const pid of ids) {
      const p = await ler("pedido:" + pid);
      if (p && !p.pedido_local_id && p.cliente?.email === String(customer.email).toLowerCase() && Number(p.valor) === Number(t.amount) && p.status === "pending")
        hits.push(pid);
    }
    if (hits.length === 1) return hits[0];
    if (hits.length > 1) await lpush("revisao_manual", { motivo: "ambiguidade", amount: t.amount, em: new Date().toISOString() });
  }
  return id && await ler("pedido:" + id) ? id : null;
}

/* ---------- Lembretes de Pix não pago ----------
   A Resend agenda o envio (scheduled_at). O cron diário do Hobby não alcança 5 min nem 1 h.
   1) 5 min  2) 1 h  3) 24 h. Pagou: cancela o que ainda não saiu. */
const chaveLembrete = email => "lembrete:" + email;
const LEMBRETES = [
  { n: 1, ms: 5 * 60000, assunto: "Falta só confirmar o Pix do seu Kit ABA" },
  { n: 2, ms: 60 * 60000, assunto: "Seu Kit ABA ainda está aguardando confirmação" },
  { n: 3, ms: 24 * 60 * 60000, assunto: "Último lembrete sobre o seu Kit ABA" }
];
function chaveResend() { return env.RESEND_FULL_API_KEY || env.RESEND_API_KEY; }
function urlSite() {
  if (env.DOMINIO) return String(env.DOMINIO).replace(/\/$/, "");
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return "https://" + env.VERCEL_PROJECT_PRODUCTION_URL;
  if (env.VERCEL_URL) return "https://" + env.VERCEL_URL;
  return "https://drarafaela.online";
}
function idsLembrete(salvo) {
  if (!salvo) return [];
  if (typeof salvo === "string") return [salvo];
  return Array.isArray(salvo.ids) ? salvo.ids.filter(Boolean) : [];
}
export async function cancelarLembrete(email) {
  if (demo() || !chaveResend()) return;
  const ids = idsLembrete(await ler(chaveLembrete(email)));
  if (!ids.length) return;
  let pendente = false;
  for (const id of ids) {
    const r = await fetch(`https://api.resend.com/emails/${id}/cancel`, { method: "POST",
      headers: { Authorization: "Bearer " + chaveResend() }, signal: AbortSignal.timeout(4000) });
    if (r.status === 422) { pendente = true; continue; } // ainda na fila: o próximo aviso tenta de novo
    if (!r.ok && r.status !== 404) throw new Error("lembrete cancelar " + r.status);
  }
  if (!pendente) await apagar(chaveLembrete(email));
}
function htmlLembrete(p, pix, n) {
  const valor = "R$ " + p.valor.toFixed(2).replace(".", ",");
  const nome = esc((p.cliente.name || "").split(" ")[0] || "");
  const link = urlSite() + "/?pagar=" + encodeURIComponent(p.pedido_local_id || p.syncpay_id || "");
  const intro = n === 1
    ? "O Pix do Kit ABA foi gerado, mas o pagamento ainda não apareceu por aqui."
    : n === 2
      ? "O pedido do Kit ABA continua aguardando a confirmação do Pix."
      : "Este é o último lembrete sobre o Pix do Kit ABA. Se ainda quiser o material, o link abaixo abre o mesmo pedido.";
  return `<p>Olá, ${nome}.</p><p>${intro}</p><p>Valor: <b>${valor}</b>, pagamento único, com 7 dias de garantia.</p><p><a href="${esc(link)}">Voltar e pagar o Pix</a></p><p>Se o código já tiver expirado, o mesmo link gera um Pix novo, sem preencher tudo de novo.</p><p>Para pagar agora, copie o código e cole no app do banco, em Pix Copia e Cola:</p><p style="font-family:monospace;word-break:break-all;background:#f2f4f1;padding:12px">${esc(pix)}</p><p>O acesso chega neste e-mail assim que o pagamento for confirmado. Se você já pagou, pode ignorar esta mensagem.</p>`;
}
export async function agendarLembrete(id, p, pix) {
  if (demo() || !pix || !chaveResend() || !env.EMAIL_FROM) return;
  if ((await ler("pedido:" + id))?.ja_foi_pago) return; // pago antes de agendar
  await cancelarLembrete(p.cliente.email); // um conjunto por pessoa: vale o Pix mais novo
  const ids = [];
  for (const item of LEMBRETES) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST",
      headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": "lembrete-" + item.n + "-" + id },
      body: JSON.stringify({ from: env.EMAIL_FROM, to: [p.cliente.email], reply_to: env.EMAIL_SUPORTE || undefined,
        scheduled_at: new Date(Date.now() + item.ms).toISOString(),
        subject: item.assunto,
        html: htmlLembrete(p, pix, item.n) }),
      signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("lembrete " + r.status);
    ids.push((await r.json()).id);
  }
  await gravar(chaveLembrete(p.cliente.email), { ids }, 2 * 86400);
}

/* ---------- Mudança de status. Entrega e Purchase uma vez só. ---------- */
function ocorreu(extra) {
  return extra?.occurred_at || extra?.paid_at || new Date().toISOString();
}

export async function aplicarStatus(id, status, extra = {}) {
  return comTrava("trava:pedido:" + id, async () => {
    const p = await ler("pedido:" + id);
    if (!p) return null;
    const quando = ocorreu(extra);
    if (p.ultimo_evento_em && extra.occurred_at && Date.parse(extra.occurred_at) < Date.parse(p.ultimo_evento_em) && extra.fonte !== "conciliacao")
      return p;
    if (extra.amount != null && p.valor_centavos != null && centavos(extra.amount) !== p.valor_centavos) p.divergencia_valor = true;
    if (extra.currency && extra.currency !== "BRL") p.divergencia_moeda = true;
    if (extra.net_amount != null) p.valor_liquido_centavos = centavos(extra.net_amount);
    if (extra.tracking && !p.rastreio_syncpay) p.rastreio_syncpay = extra.tracking;
    if (extra.paid_at) p.pagoEm = p.pagoEm || extra.paid_at;
    if (extra.refunded_at) p.reembolsadoEm = extra.refunded_at;

    const atual = p.status;
    let novo = status;
    if (!["pending", "completed", "failed", "refused", "three_ds_failed", "refunding", "refunded", "chargeback", "med"].includes(status)) {
      p.status_desconhecido = status;
      novo = atual;
    }
    if (atual !== "pending" && novo === "pending") novo = atual;
    if (FINAIS_PAGOS.includes(atual) && FALHAS.includes(novo) && extra.fonte !== "conciliacao") novo = atual;
    if (NAO_REBAIXA.includes(atual) && extra.fonte !== "conciliacao") novo = atual;
    if (atual === "refunding" && novo === "completed" && extra.fonte !== "conciliacao") novo = atual;

    if (novo === "completed" || extra.paid_at) {
      p.ja_foi_pago = true;
      p.pagoEm = p.pagoEm || extra.paid_at || extra.occurred_at || new Date().toISOString();
    }
    if (novo === "refunded") {
      p.ja_foi_pago = p.ja_foi_pago || !!p.pagoEm || !!extra.paid_at;
      p.valor_reembolsado_centavos = p.valor_centavos ?? centavos(p.valor);
      p.reembolsadoEm = p.reembolsadoEm || extra.refunded_at || quando;
    }
    if (novo === "chargeback") {
      p.chargeback = true;
      p.ja_foi_pago = p.ja_foi_pago || !!p.pagoEm || !!extra.paid_at;
    }
    if (novo === "med") p.med = true;
    p.status = novo;
    if (extra.occurred_at) p.ultimo_evento_em = extra.occurred_at;
    await gravar("pedido:" + id, p);
    await gravarAnalitico(id, p).catch(() => {});
    // Pagou: derruba o lembrete agendado. Falha aqui não atrapalha a entrega.
    if (p.ja_foi_pago && p.cliente?.email) await cancelarLembrete(p.cliente.email).catch(e => console.error("lembrete", e.message));

    const primeiroAvisoEstorno = ["refunded", "chargeback"].includes(status) && !p.capi_enviado && extra.primeiro;
    if (p.ja_foi_pago && p.status === "completed") {
      await enfileirar("capi_purchase", "capi:" + id, { pedidoId: id });
      await enfileirar("entrega", "entrega:" + id, { pedidoId: id });
    }
    if (primeiroAvisoEstorno) {
      await marcarFila("capi:" + id, { estado: "cancelado", tipo: "capi_purchase", chave: "capi:" + id });
    }
    if (["refunded", "chargeback"].includes(p.status) && !(await ler("capi:" + id))) {
      await marcarFila("capi:" + id, { estado: "cancelado", tipo: "capi_purchase", chave: "capi:" + id });
    }
    await enfileirar("analitico", "an:" + (p.pedido_local_id || id), { pedidoId: id, localId: p.pedido_local_id });
    return p;
  });
}

export async function completarPedidoBase(b, req, extras) {
  const cookies = extras.cookies || {};
  const utmBody = sanitizarUtm(b.utm || b.atribuicao?.ultimo?.utm || {});
  const fbpC = sanitizarIdMeta(b.fbp || cookies._fbp, "fbp");
  const fbcC = sanitizarIdMeta(b.fbc || cookies._fbc, "fbc");
  const fbclid = utmBody.utm.fbclid || "";
  const fbc = montarFbc(fbcC.v, fbclid, b.atribuicao?.ultimo?.fbclidEm || b.atribuicao?.primeiro?.em);
  const ctx = sanitizarContexto(b.contexto || {}, b.pagina, req);
  const descartes = [...utmBody.descartes, ...ctx.flags];
  if (fbpC.descarte) descartes.push("fbp");
  if (fbcC.descarte) descartes.push("fbc");
  return { utm: extras.utm || utmBody.utm, fbp: extras.fbp ?? fbpC.v, fbc: extras.fbc ?? fbc, ctx, descartes };
}

/* ---------- Conciliação pela listagem (não gasta o limite de 5 consultas) ---------- */
function ymdSP(d) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export async function listarTransacoes({ start, end, status, per_page = 100 }) {
  const todas = [];
  let cursor = null;
  for (let i = 0; i < 20; i++) {
    const u = new URL(SYNC + "/api/partner/v2/transactions");
    if (cursor) { u.searchParams.set("cursor", cursor); u.searchParams.set("per_page", String(per_page)); }
    else {
      u.searchParams.set("start_date", start);
      u.searchParams.set("end_date", end);
      u.searchParams.set("per_page", String(per_page));
      if (status) u.searchParams.set("status", status);
    }
    const d = await sync(u.pathname + u.search);
    for (const row of d.data || []) todas.push(row.transaction || row);
    if (!d.meta?.has_more) break;
    cursor = d.meta.next_cursor;
  }
  return todas;
}

export async function conciliarLista({ dias = 2, status, start, end } = {}) {
  if (demo()) return { ok: true, demo: true };
  const ultima = await ler("conciliar_em");
  if (ultima?.em && Date.now() - ultima.em < 20000 && !status) return { ok: true, recente: true };
  if (!await travar("trava:conciliar", 25)) return { ok: true, ocupado: true };
  try {
    await gravar("conciliar_em", { em: Date.now() }, 60);
    const fim = end ? new Date(end + "T12:00:00-03:00") : new Date();
    const ini = start ? new Date(start + "T12:00:00-03:00") : new Date(Date.now() - (dias - 1) * 86400000);
    const lista = await listarTransacoes({ start: start || ymdSP(ini), end: end || ymdSP(fim), status });
    let atualizados = 0, semPedido = 0;
    for (const t of lista) {
      const id = await correlacionar(t, null);
      if (!id || !await ler("pedido:" + id)) {
        if (String(t.description || "").startsWith("Kit ABA")) {
          await lpush("sem_pedido", { reference_id: t.reference_id, status: t.status, amount: t.amount, em: new Date().toISOString() });
          semPedido++;
        }
        continue;
      }
      await aplicarStatus(id, t.status, { ...t, fonte: "conciliacao", occurred_at: t.paid_at || t.created_at });
      atualizados++;
    }
    await processarFila(30);
    return { ok: true, atualizados, semPedido, lidos: lista.length };
  } finally {
    await apagar("trava:conciliar");
  }
}

export async function consultaIndividualRara(id) {
  const n = await incr("consulta_v2:" + id, 30 * 86400);
  if (n > 3) return null;
  try {
    const d = await sync("/api/partner/v2/transactions/" + id);
    return d.data?.transaction || null;
  } catch (e) {
    if (e.status === 429) return null;
    throw e;
  }
}

export async function migrarPedidosAntigos() {
  const ids = await ultimos(200);
  let n = 0;
  for (const id of ids) {
    const p = await ler("pedido:" + id);
    if (!p || p.pedido_local_id) {
      if (p) await gravarAnalitico(id, p).catch(() => {});
      continue;
    }
    const pag = paginaDaUrl(p.pagina, { headers: { get: () => "" } });
    p.pagina_compra = p.pagina_compra || pag.paginaId;
    p.pagina_entrada = p.pagina_entrada || pag.paginaId;
    p.linhas = p.linhas || linhasDe(p.itens || [], true);
    p.preco_estimado = true;
    p.valor_centavos = p.valor_centavos ?? centavos(p.valor);
    p.moeda = p.moeda || "BRL";
    const soma = (p.linhas || []).reduce((s, l) => s + l.valor_centavos, 0);
    if (soma !== p.valor_centavos) p.divergencia_valor = true;
    if (p.status === "completed") p.ja_foi_pago = true;
    await gravar("pedido:" + id, p);
    await gravarAnalitico(id, p);
    n++;
  }
  return n;
}

export async function saudeIntegracao() {
  const fila = [];
  for (const chave of await zrange("fila_saida", 200)) {
    const item = await ler("fila:" + chave);
    if (item && item.estado !== "enviado") fila.push({ chave, tipo: item.tipo, estado: item.estado, tentativas: item.tentativas || 0 });
  }
  return {
    fila,
    sem_pedido: await lrange("sem_pedido", 50),
    nao_conciliadas: await lrange("nao_conciliadas", 50),
    revisao_manual: await lrange("revisao_manual", 50)
  };
}
