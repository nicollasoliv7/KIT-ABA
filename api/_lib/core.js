// Regras comuns do checkout SyncPay. Segredos só em variáveis de ambiente.
import crypto from "node:crypto";

const env = process.env;
export const SYNC = "https://api.syncpayments.com.br";
export const demo = () => !env.SYNCPAY_CLIENT_ID && env.VERCEL_ENV !== "production" && (env.VERCEL_ENV === "preview" || env.CHECKOUT_DEMO === "1");
const temStore = () => !!(env.KV_REST_API_URL && env.KV_REST_API_TOKEN);
// Em produção só liga com cobrança, banco de pedidos, e-mail e webhook prontos.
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

/* ---------- Banco de pedidos (Upstash/Vercel KV por REST; memória só no modo teste) ---------- */
const mem = globalThis.__kitMem || (globalThis.__kitMem = new Map());
async function redis(cmd) {
  const r = await fetch(env.KV_REST_API_URL, { method: "POST", headers: { Authorization: "Bearer " + env.KV_REST_API_TOKEN }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error("banco " + r.status);
  return (await r.json()).result;
}
const DIAS_90 = 90 * 86400;
export async function ler(k) {
  const v = temStore() ? await redis(["GET", k]) : mem.get(k);
  return v ? JSON.parse(v) : null;
}
export async function gravar(k, v, ttl = DIAS_90) {
  if (temStore()) await redis(["SET", k, JSON.stringify(v), "EX", ttl]);
  else mem.set(k, JSON.stringify(v));
}
export async function travar(k, ttl) {
  if (temStore()) return (await redis(["SET", k, "1", "NX", "EX", ttl])) === "OK";
  if (mem.has(k)) return false;
  mem.set(k, "1"); return true;
}
export async function apagar(k) { if (temStore()) await redis(["DEL", k]); else mem.delete(k); }
export async function indexar(id) {
  if (temStore()) await redis(["ZADD", "pedidos", Date.now(), id]);
  else mem.set("pedidos", JSON.stringify([...(JSON.parse(mem.get("pedidos") || "[]")), id]));
}
export async function ultimos(n) {
  return temStore() ? redis(["ZREVRANGE", "pedidos", 0, n - 1]) : JSON.parse(mem.get("pedidos") || "[]").reverse().slice(0, n);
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
// Devolve true só quando a Meta aceitou o evento.
export async function meta(evento, id, p, quando) {
  if (demo() || !env.META_CAPI_TOKEN || !env.META_PIXEL_ID) return false;
  const nomes = p.cliente.name.toLowerCase().replace(/[^\p{L}\p{M}\s]/gu, "").trim().split(/\s+/);
  const corpo = { data: [{ event_name: evento, event_time: Math.floor((Date.parse(quando) || Date.now()) / 1000), event_id: id, action_source: "website",
    event_source_url: p.pagina,
    user_data: { em: [hash(p.cliente.email)], fn: [hash(nomes[0] || "")], ln: [hash(nomes.length > 1 ? nomes[nomes.length - 1] : "")],
      country: [hash("br")], external_id: p.vid ? [p.vid] : undefined,
      client_ip_address: p.ip, client_user_agent: p.ua, fbp: p.fbp || undefined, fbc: p.fbc || undefined },
    custom_data: { currency: "BRL", value: p.valor, content_ids: p.itens, content_type: "product", num_items: p.itens.length, order_id: evento === "Purchase" ? id : undefined } }],
    access_token: env.META_CAPI_TOKEN };
  if (env.META_TEST_CODE) corpo.test_event_code = env.META_TEST_CODE;
  const r = await fetch(`https://graph.facebook.com/${env.META_API_VERSION || "v23.0"}/${env.META_PIXEL_ID}/events`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(4000) });
  if (!r.ok) console.error("CAPI", evento, r.status);
  return r.ok;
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

/* ---------- Mudança de status (webhook ou consulta). Entrega e Purchase uma vez só. ---------- */
export async function aplicarStatus(id, status) {
  const p = await ler("pedido:" + id);
  if (!p) return null;
  // Um aviso atrasado de "pendente" não desfaz um pagamento ou estorno já registrado.
  if (status !== p.status && !(p.status !== "pending" && status === "pending")) {
    p.status = status;
    if (status === "completed") p.pagoEm = p.pagoEm || new Date().toISOString();
    await gravar("pedido:" + id, p);
  }
  // Purchase para a Meta: não depende do e-mail de entrega. A trava vira a marca de "já enviado".
  if (p.status === "completed" && await travar("capi:" + id, DIAS_90)) {
    const ok = await meta("Purchase", id, p, p.pagoEm).catch(e => console.error("CAPI", e.message));
    if (!ok) await apagar("capi:" + id);
  }
  if (p.status === "completed" && !p.entregue && await travar("entrega:" + id, 120)) {
    try {
      await entregar(id, p);
      p.entregue = true;
      await gravar("pedido:" + id, p);
    } finally { await apagar("entrega:" + id); }
  }
  return p;
}
