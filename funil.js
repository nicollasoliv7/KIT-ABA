/* Configuração, pixel da Meta e links do funil. Usado por index, upsell e obrigado. */
(function () {
  var C = window.CONFIG_FUNIL || {};
  function ok(v) { return typeof v === "string" && v.trim() !== "" && v.indexOf("SEU_VALOR_AQUI") === -1; }
  var ck = C.checkout || {};
  var precos = C.precos || {};

  /* ---------- Pixel da Meta ---------- */
  var pixelOk = /^\d{5,20}$/.test(String(C.pixelMetaId || "").trim());
  if (pixelOk) {
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
    fbq("init", String(C.pixelMetaId).trim());
  }
  function evento(nome, dados, personalizado) {
    if (!pixelOk || typeof window.fbq !== "function") return;
    fbq(personalizado ? "trackCustom" : "track", nome, dados || {});
  }
  evento("PageView");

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
    config: C, configurado: ok, evento: evento, pixelAtivo: pixelOk,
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
