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
    if (!id || !/^[\w.-]+$/.test(id)) return;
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
  function parametrosRastreio(busca) {
    var atual = new URLSearchParams(busca != null ? busca : location.search), saida = {};
    RASTREIO.forEach(function (k) { if (atual.get(k)) saida[k] = atual.get(k); });
    return saida;
  }
  function guardarUtms() {
    try {
      var p = parametrosRastreio();
      if (Object.keys(p).length) sessionStorage.setItem("funil_utms", JSON.stringify(p));
    } catch (e) {}
  }
  function utmsGuardadas() {
    var p = parametrosRastreio();
    if (Object.keys(p).length) return p;
    try { return JSON.parse(sessionStorage.getItem("funil_utms") || "{}"); } catch (e) { return {}; }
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
    var p = utmsGuardadas(), q = new URLSearchParams(p).toString();
    return q ? pagina + (pagina.indexOf("?") === -1 ? "?" : "&") + q : pagina;
  }

  window.FUNIL = {
    config: C, configurado: ok, evento: evento, pixelAtivo: pixelOk, visitante: visitante,
    montarUrlCheckout: montarUrlCheckout, urlCheckoutKit: urlCheckoutKit,
    urlComUtmInterna: urlComUtmInterna, utms: utmsGuardadas, precos: precos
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
