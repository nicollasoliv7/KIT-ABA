// Atribuição, página de origem e cookies. Campos internos do Kit ABA.
import crypto from "node:crypto";
export const CAMPOS_UTM = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "src", "sck"];
export const PAGINAS = ["principal", "principal_v2", "downsell", "oferta_saida", "upsell", "quiz", "estatica", "estatica_downsell", "estatica_oferta"];
const POSICOES = ["cta", "popup_saida", "upsell_modal"];

export function txtLimitado(v, n) {
  if (typeof v !== "string") return { ok: false, v: "" };
  if (v.length > n) return { ok: false, v: "", excedeu: true };
  return { ok: true, v };
}

export function lerCookies(req) {
  const raw = req.headers.get("cookie") || "";
  const out = {};
  for (const parte of raw.split(";")) {
    const i = parte.indexOf("=");
    if (i < 1) continue;
    out[parte.slice(0, i).trim()] = decodeURIComponent(parte.slice(i + 1).trim());
  }
  return out;
}

export function hostsPermitidos(req) {
  const env = process.env;
  const hosts = new Set(["drarafaela.online", "www.drarafaela.online"]);
  if (env.VERCEL_ENV !== "production") {
    if (env.VERCEL_URL) hosts.add(env.VERCEL_URL.replace(/^https?:\/\//, "").split("/")[0]);
    const h = req.headers.get("x-forwarded-host") || req.headers.get("host");
    if (h) hosts.add(h.split(":")[0]);
    hosts.add("localhost");
    hosts.add("127.0.0.1");
  }
  return hosts;
}

export function paginaDaUrl(pagina, req) {
  const flags = [];
  let url;
  try { url = new URL(String(pagina || ""), "https://drarafaela.online"); }
  catch { return { paginaId: "desconhecida", flags: ["url_invalida"] }; }
  if (pagina && /^https?:/i.test(pagina) && !hostsPermitidos(req).has(url.hostname))
    flags.push("host_nao_permitido");
  const path = (url.pathname || "/").replace(/\/+$/, "") || "/";
  const v = url.searchParams.get("v");
  let paginaId = "desconhecida";
  if (path === "/" || path === "/index.html") {
    if (!v) paginaId = "principal";
    else if (v === "2") paginaId = "principal_v2";
    else flags.push("versao_desconhecida");
  } else if (path === "/downsell.html" || path === "/downsell") paginaId = "downsell";
  else if (path === "/quiz.html" || path === "/quiz") paginaId = "quiz";
  else if (path === "/kit.html" || path === "/kit") paginaId = "estatica";
  else if (path === "/kit-27.html" || path === "/kit-27") paginaId = "estatica_downsell";
  else if (path === "/kit-19.html" || path === "/kit-19") paginaId = "estatica_oferta";
  else if (path === "/oferta.html" || path === "/oferta") paginaId = "oferta_saida";
  else if (path === "/upsell.html" || path === "/upsell") paginaId = "upsell";
  return { paginaId, flags, url };
}

export function paginaIdValida(v) {
  return PAGINAS.includes(v) ? v : "";
}

export function sanitizarUtm(origem) {
  const utm = {}, descartes = [];
  if (!origem || typeof origem !== "object") return { utm, descartes };
  for (const k of CAMPOS_UTM) {
    if (origem[k] == null || origem[k] === "") continue;
    const t = txtLimitado(origem[k], 500);
    if (!t.ok) { descartes.push(k); continue; }
    utm[k] = t.v;
  }
  if (origem.fbclid != null && origem.fbclid !== "") {
    const t = txtLimitado(origem.fbclid, 1000);
    if (!t.ok) descartes.push("fbclid");
    else utm.fbclid = t.v;
  }
  return { utm, descartes };
}

export function sanitizarIdMeta(v, nome) {
  if (v == null || v === "") return { v: "", descarte: false };
  const t = txtLimitado(v, 1000);
  return t.ok ? { v: t.v, descarte: false } : { v: "", descarte: true, nome };
}

export function montarFbc(fbc, fbclid, quandoMs) {
  if (fbc) return fbc;
  if (!fbclid) return "";
  const ms = Number(quandoMs) || Date.now();
  return "fb.1." + ms + "." + fbclid;
}

export function sanitizarContexto(ctx, paginaUrl, req) {
  const daUrl = paginaDaUrl(paginaUrl, req);
  const informado = paginaIdValida(ctx && ctx.paginaId);
  const flags = [...daUrl.flags];
  let pagina_compra = daUrl.paginaId;
  if (informado && informado !== daUrl.paginaId && daUrl.paginaId !== "desconhecida")
    flags.push("pagina_divergente");
  if (daUrl.paginaId === "desconhecida" && informado) pagina_compra = informado;
  if (!PAGINAS.includes(pagina_compra)) pagina_compra = "desconhecida";
  const posicao = POSICOES.includes(ctx && ctx.posicao) ? ctx.posicao : "cta";
  let cta_id = "";
  if (ctx && typeof ctx.ctaId === "string" && ctx.ctaId.length <= 80 && /^[\w.:-]+$/.test(ctx.ctaId))
    cta_id = ctx.ctaId;
  const entradaInformada = paginaIdValida(ctx && ctx.paginaEntrada);
  const primeiro = paginaIdValida(ctx && ctx.paginaPrimeiroToque);
  return {
    pagina_compra,
    pagina_entrada: entradaInformada || pagina_compra,
    pagina_primeiro_toque: primeiro || entradaInformada || pagina_compra,
    posicao,
    cta_id,
    flags
  };
}

export function urlFonteEvento(pagina) {
  try {
    const u = new URL(String(pagina || ""), "https://drarafaela.online");
    const q = new URLSearchParams();
    if (u.searchParams.get("v")) q.set("v", u.searchParams.get("v"));
    for (const k of CAMPOS_UTM) if (u.searchParams.get(k)) q.set(k, u.searchParams.get(k));
    if (u.searchParams.get("fbclid")) q.set("fbclid", u.searchParams.get("fbclid"));
    const s = q.toString();
    return u.origin + u.pathname + (s ? "?" + s : "");
  } catch {
    return "https://drarafaela.online/";
  }
}

export function paginaHttps(pagina) {
  try {
    const u = new URL(String(pagina || ""), "https://drarafaela.online");
    if (u.protocol !== "https:") return "https://drarafaela.online" + (u.pathname || "/");
    return u.origin + u.pathname;
  } catch {
    return "https://drarafaela.online/";
  }
}

export function centavos(reais) {
  return Math.round(Number(reais || 0) * 100);
}
export function reais(c) {
  return Math.round(Number(c || 0)) / 100;
}

export function tokenIgual(recebido, esperado) {
  if (!esperado || typeof recebido !== "string") return false;
  const a = Buffer.from(recebido);
  const b = Buffer.from(esperado);
  if (a.length !== b.length) {
    crypto.timingSafeEqual(Buffer.alloc(b.length), b);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export function bearer(req) {
  const h = req.headers.get("authorization") || "";
  return h.startsWith("Bearer ") ? h.slice(7) : "";
}
