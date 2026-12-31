/* Configuração, pixel da Meta e links do funil. Usado por index, upsell e obrigado. */
(function () {
  var C = window.CONFIG_FUNIL || {};
  function ok(v) { return typeof v === "string" && v.trim() !== "" && v.indexOf("SEU_VALOR_AQUI") === -1; }
  var ck = C.checkout || {};
  var precos = C.precos || {};

  /* ---------- Pixel da Meta ---------- */
  var pixelOk = /^\d{5,20}$/.test(String(C.pixelMetaId || "").trim());
  function prepararFilaPixel() {
    if (window.fbq) return;
    var n = window.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
    if (!window._fbq) window._fbq = n;
    n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
  }
  function carregarPixel() {
    if (!pixelOk) return;
    if (window.fbq && window.fbq.callMethod) return;
    prepararFilaPixel();
    if (document.querySelector('script[src="https://connect.facebook.net/en_US/fbevents.js"]')) return;
    var t = document.createElement("script");
    t.async = true;
    t.fetchPriority = "low"; // o vídeo tem prioridade na rede
    t.src = "https://connect.facebook.net/en_US/fbevents.js";
    var s = document.getElementsByTagName("script")[0];
    s.parentNode.insertBefore(t, s);
  }
  function agendarPixel() {
    if (!pixelOk) return;
    var ja = false;
    var go = function () { if (ja) return; ja = true; carregarPixel(); };
    try {
      var obs = new PerformanceObserver(function (lista) {
        if (lista.getEntries().length) { obs.disconnect(); go(); }
      });
      obs.observe({ type: "largest-contentful-paint", buffered: true });
    } catch (e) {}
    if ("requestIdleCallback" in window) requestIdleCallback(go, { timeout: 2000 });
    window.addEventListener("load", function () { setTimeout(go, 900); }, { once: true });
    setTimeout(go, 2800);
  }
  if (pixelOk) {
    prepararFilaPixel();
    fbq("init", String(C.pixelMetaId).trim(), { external_id: visitante() });
    agendarPixel();
  }
  // Identificador aleatório deste navegador (sem dado pessoal). O pixel e a API de Conversões usam o mesmo.
  function visitante() {
    var v = "";
    try { v = localStorage.getItem("kit_vid") || ""; } catch (e) {}
    if (!/^[0-9a-f]{64}$/.test(v)) {
      v = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(32)), function (b) { return (b < 16 ? "0" : "") + b.toString(16); }).join("");
      try { localStorage.setItem("kit_vid", v); } catch (e) {}
    }
    return v;
  }
  // Guarda o clique do anúncio no cookie _fbc (formato da Meta), caso o pixel seja bloqueado ou demore.
  (function () {
    var id = new URLSearchParams(location.search).get("fbclid");
    if (!id) return;
    var m = document.cookie.match("(?:^|; )_fbc=([^;]*)");
    if (m && m[1].split(".").slice(3).join(".") === id) return;
    document.cookie = "_fbc=fb.1." + Date.now() + "." + id + "; max-age=" + 90 * 86400 + "; path=/; SameSite=Lax";
  })();
  function evento(nome, dados, personalizado) {
    if (!pixelOk || typeof window.fbq !== "function") return;
    fbq(personalizado ? "trackCustom" : "track", nome, dados || {});
  }
  evento("PageView");
  // ViewContent nas páginas de venda, com a oferta e o valor de cada uma.
  var OFERTA = { lp: "kit", downsell: "downsell", volta: "saida" }[document.body && document.body.getAttribute("data-funil")];
  if (OFERTA) evento("ViewContent", { content_ids: [OFERTA], content_type: "product", content_name: C.produto, value: precos[OFERTA], currency: "BRL" });

  /* ---------- UTMs e parâmetros de rastreio ---------- */
  var RASTREIO = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "utm_id", "src", "sck", "fbclid"];
  var ATR_CHAVE = "kit_atribuicao_v1", ATR_MS = 30 * 86400 * 1000;
  function storageGet(k) {
    try { var v = localStorage.getItem(k); if (v) return v; } catch (e) {}
    try { return sessionStorage.getItem(k); } catch (e) { return null; }
  }
  function storageSet(k, v) {
    try { localStorage.setItem(k, v); } catch (e) {}
    try { sessionStorage.setItem(k, v); } catch (e) {}
  }
  function parametrosRastreio(busca) {
    var atual = new URLSearchParams(busca != null ? busca : location.search), saida = {};
    RASTREIO.forEach(function (k) { if (atual.get(k)) saida[k] = atual.get(k); });
    return saida;
  }
  function paginaIdAtual() {
    var path = (location.pathname || "/").replace(/\/+$/, "") || "/";
    var v = new URLSearchParams(location.search).get("v");
    if (path === "/" || path === "/index.html") {
      if (!v) return "principal";
      if (v === "2") return "principal_v2";
      return "desconhecida";
    }
    if (path === "/downsell.html" || path === "/downsell") return "downsell";
    if (path === "/oferta.html" || path === "/oferta") return "oferta_saida";
    if (path === "/upsell.html" || path === "/upsell") return "upsell";
    if (path === "/quiz.html" || path === "/quiz") return "quiz";
    if (path === "/kit.html" || path === "/kit") return "estatica";
    if (path === "/kit-27.html" || path === "/kit-27") return "estatica_downsell";
    if (path === "/kit-19.html" || path === "/kit-19") return "estatica_oferta";
    return "desconhecida";
  }
  function urlSanitizada() {
    try {
      var u = new URL(location.href), q = new URLSearchParams();
      if (u.searchParams.get("v")) q.set("v", u.searchParams.get("v"));
      RASTREIO.forEach(function (k) { if (u.searchParams.get(k)) q.set(k, u.searchParams.get(k)); });
      var s = q.toString();
      return u.origin + u.pathname + (s ? "?" + s : "");
    } catch (e) { return location.pathname; }
  }
  function referrerSanitizado() {
    try {
      if (!document.referrer) return "";
      var u = new URL(document.referrer);
      return u.origin + u.pathname;
    } catch (e) { return ""; }
  }
  function mesmoToque(a, b) {
    if (!a || !b) return false;
    return RASTREIO.every(function (k) { return String(a[k] || "") === String(b[k] || ""); });
  }
  function lerAtribuicao() {
    var bruto = storageGet(ATR_CHAVE), dados = null;
    try { dados = bruto ? JSON.parse(bruto) : null; } catch (e) { dados = null; }
    if (!dados) {
      try {
        var antigo = JSON.parse(sessionStorage.getItem("funil_utms") || "null");
        if (antigo && typeof antigo === "object") {
          dados = { primeiro: { utm: antigo, em: Date.now(), pagina: paginaIdAtual() }, ultimo: { utm: antigo, em: Date.now(), pagina: paginaIdAtual() } };
        }
      } catch (e) {}
    }
    if (dados && dados.primeiro && dados.primeiro.em && Date.now() - dados.primeiro.em > ATR_MS) dados = null;
    return dados || { primeiro: null, ultimo: null };
  }
  function guardarUtms() {
    var atual = parametrosRastreio();
    var dados = lerAtribuicao();
    var agora = Date.now();
    var pagina = paginaIdAtual();
    var entradaUrl = new URLSearchParams(location.search).get("entrada");
    if (!dados.primeiro) {
      dados.primeiro = { utm: atual, em: agora, pagina: pagina, url: urlSanitizada(), referrer: referrerSanitizado(), fbclidEm: atual.fbclid ? agora : 0 };
    }
    var campanhaNova = Object.keys(atual).length && !mesmoToque(atual, (dados.ultimo && dados.ultimo.utm) || {});
    if (campanhaNova) {
      dados.ultimo = { utm: atual, em: agora, pagina: pagina, url: urlSanitizada(), referrer: referrerSanitizado(), fbclidEm: atual.fbclid ? agora : ((dados.ultimo && dados.ultimo.fbclidEm) || 0) };
    } else if (!dados.ultimo) {
      dados.ultimo = dados.primeiro;
    }
    if (entradaUrl && /^(principal|principal_v2|downsell|oferta_saida|upsell|quiz|estatica|estatica_downsell|estatica_oferta)$/.test(entradaUrl)) dados.entrada = entradaUrl;
    else if (!dados.entrada) dados.entrada = (dados.ultimo && dados.ultimo.pagina) || pagina;
    if (!dados.primeiroToque) dados.primeiroToque = (dados.primeiro && dados.primeiro.pagina) || pagina;
    storageSet(ATR_CHAVE, JSON.stringify(dados));
    try { if (Object.keys(atual).length) sessionStorage.setItem("funil_utms", JSON.stringify(atual)); } catch (e) {}
  }
  function utmsGuardadas() {
    var dados = lerAtribuicao();
    var u = (dados.ultimo && dados.ultimo.utm) || {};
    if (Object.keys(u).length) return u;
    return parametrosRastreio();
  }
  function atribuicao() {
    var dados = lerAtribuicao();
    return {
      utm: utmsGuardadas(),
      primeiro: dados.primeiro || null,
      ultimo: dados.ultimo || null,
      paginaEntrada: dados.entrada || paginaIdAtual(),
      paginaPrimeiroToque: dados.primeiroToque || paginaIdAtual()
    };
  }
  function cookie(n) {
    var m = document.cookie.match("(?:^|; )" + n + "=([^;]*)");
    return m ? m[1] : "";
  }
  function fbcAtual() {
    var c = cookie("_fbc");
    if (c) return c;
    var dados = lerAtribuicao();
    var fbclid = (dados.ultimo && dados.ultimo.utm && dados.ultimo.utm.fbclid) || (dados.primeiro && dados.primeiro.utm && dados.primeiro.utm.fbclid) || "";
    if (!fbclid) return "";
    var ms = (dados.ultimo && dados.ultimo.fbclidEm) || (dados.primeiro && dados.primeiro.fbclidEm) || (dados.primeiro && dados.primeiro.em) || Date.now();
    return "fb.1." + ms + "." + fbclid;
  }
  function contextoClique(el) {
    var posicao = "cta";
    if (el && (el.id === "saidaBtn" || (el.closest && el.closest("#saida")))) posicao = "popup_saida";
    var ctaId = (el && (el.id || el.getAttribute("data-cta-id"))) || "";
    if (!ctaId && el) {
      var lista = document.querySelectorAll("a[data-cta], a[data-oferta]");
      for (var i = 0; i < lista.length; i++) if (lista[i] === el) { ctaId = (el.getAttribute("data-oferta") || "cta") + "-" + (i + 1); break; }
    }
    var a = atribuicao();
    return { paginaId: paginaIdAtual(), posicao: posicao, ctaId: ctaId, paginaEntrada: a.paginaEntrada, paginaPrimeiroToque: a.paginaPrimeiroToque };
  }
  guardarUtms();

  /* ---------- Montagem da URL do checkout ----------
     FORMATO DA PERFECT PAY: link do produto + parâmetros na query.
     Para outro gateway (Hotmart, Kiwify, Eduzz, Cakto...), mude só esta função. */
  function montarUrlCheckout(linkBase, extras) {
    if (!ok(linkBase)) return "";
    var url = new URL(linkBase, location.href);
    var params = utmsGuardadas();
    Object.keys(extras || {}).forEach(function (k) { if (extras[k] != null) params[k] = extras[k]; });
    Object.keys(params).forEach(function (k) { url.searchParams.set(k, params[k]); });
    return url.toString();
  }

  /* Bumps: na Perfect Pay os order bumps são oferecidos DENTRO do checkout do kit.
     Por isso a página não escolhe bumps e sempre manda para o checkout do kit.
     O argumento é aceito só para manter o formato pedido no briefing. */
  function urlCheckoutKit(/* bumpsMarcados */) {
    return montarUrlCheckout(ck.kit);
  }
  function urlComUtmInterna(pagina) {
    var url = new URL(pagina, location.href);
    var p = utmsGuardadas();
    Object.keys(p).forEach(function (k) { if (p[k] && !url.searchParams.has(k)) url.searchParams.set(k, p[k]); });
    var a = atribuicao();
    if (a.paginaEntrada && !url.searchParams.has("entrada")) url.searchParams.set("entrada", a.paginaEntrada);
    var atualV = new URLSearchParams(location.search).get("v");
    if (atualV && !url.searchParams.has("v") && /(?:^|\/)(?:index\.html)?$/.test(url.pathname)) url.searchParams.set("v", atualV);
    return url.pathname.replace(/^\//, "") + url.search;
  }

  window.FUNIL = {
    config: C, configurado: ok, evento: evento, pixelAtivo: pixelOk, visitante: visitante,
    montarUrlCheckout: montarUrlCheckout, urlCheckoutKit: urlCheckoutKit,
    urlComUtmInterna: urlComUtmInterna, utms: utmsGuardadas, precos: precos,
    atribuicao: atribuicao, fbc: fbcAtual, paginaId: paginaIdAtual, contextoClique: contextoClique
  };

  /* ---------- E-mail de suporte vindo do config ---------- */
  document.addEventListener("DOMContentLoaded", function () {
    if (!ok(C.emailSuporte)) return;
    document.querySelectorAll("[data-suporte]").forEach(function (el) {
      el.textContent = C.emailSuporte;
      var a = el.closest("a");
      if (a) a.href = "mailto:" + C.emailSuporte;
    });
  });
})();
