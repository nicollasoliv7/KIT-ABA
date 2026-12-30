/* Botões laranja fora da oferta: descem até a oferta, seguem devagar até o botão de compra e abrem o checkout.
   Quem toca ou rola no caminho pula a descida e vai direto ao checkout: o clique em comprar nunca se perde.
   Só "voltar" e Esc cancelam. O botão da própria oferta abre o checkout direto. */
(function () {
  var oferta = document.getElementById("oferta");
  var alvo = oferta && oferta.querySelector("a[data-cta]");
  if (!alvo) return;
  var viagem = null;
  var SINAIS = ["touchstart", "pointerdown", "wheel", "keydown"];

  function cancelar() {
    if (!viagem) return;
    cancelAnimationFrame(viagem.raf);
    clearTimeout(viagem.espera);
    clearTimeout(viagem.limite);
    viagem = null;
    SINAIS.forEach(function (s) { removeEventListener(s, apressar, true); });
    removeEventListener("popstate", cancelar, true);
  }

  // Para a descida e abre o checkout. A pequena espera deixa o toque terminar antes de a janela aparecer.
  function apressar(e) {
    if (!viagem || viagem.apressada) return;
    if (e && e.type === "keydown" && e.key === "Escape") return cancelar();
    viagem.apressada = true;
    cancelAnimationFrame(viagem.raf);
    abrir();
  }

  function topoDoSite() {
    var t = document.querySelector(".top");
    return t ? t.offsetHeight : 0;
  }
  function limitar(y) { return Math.max(0, Math.min(y, document.documentElement.scrollHeight - innerHeight)); }
  // Calculados a cada quadro: imagens que carregam no caminho mudam as posições.
  function yOferta() { return limitar(oferta.getBoundingClientRect().top + scrollY - topoDoSite()); }
  function yBotao() {
    var r = alvo.getBoundingClientRect();
    return limitar(r.top + scrollY - (innerHeight + topoDoSite() - r.height) / 2);
  }
  function ir(y) { scrollTo({ top: y, behavior: "instant" }); }

  function mover(destino, ms, curva, fim) {
    var v = viagem, de = scrollY, inicio = 0, ultimo = de;
    v.raf = requestAnimationFrame(function quadro(agora) {
      if (viagem !== v) return;
      // rolagem que não veio daqui (ex.: barra de rolagem) também cancela
      if (Math.abs(scrollY - ultimo) > 80) return apressar();
      if (!inicio) inicio = agora;
      var p = Math.min(1, (agora - inicio) / ms);
      ir(de + (destino() - de) * curva(p));
      ultimo = scrollY;
      if (p < 1) v.raf = requestAnimationFrame(quadro); else fim();
    });
  }

  function abrir() {
    clearTimeout(viagem.espera);
    viagem.espera = setTimeout(function () {
      cancelar();
      window.KIT_AUTO = true;
      try { alvo.click(); } finally { window.KIT_AUTO = false; }
    }, 450);
  }

  function partir() {
    cancelar();
    viagem = {};
    SINAIS.forEach(function (s) { addEventListener(s, apressar, { capture: true, passive: true }); });
    addEventListener("popstate", cancelar, true);
    // se o aparelho travar a animação, o checkout abre assim mesmo
    viagem.limite = setTimeout(apressar, 7000);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { ir(yBotao()); return abrir(); }
    mover(yOferta, 900, function (p) { return p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }, function () {
      var falta = Math.abs(yBotao() - scrollY);
      mover(yBotao, Math.max(1200, Math.min(3500, falta * 2.6)), function (p) { return .5 - Math.cos(Math.PI * p) / 2; }, abrir);
    });
  }

  // "window" em captura roda antes do checkout.js (que escuta no document).
  addEventListener("click", function (e) {
    // o clique do toque que apressou a descida não deve acionar mais nada
    if (viagem) { e.preventDefault(); e.stopImmediatePropagation(); return apressar(); }
    var a = e.target.closest && e.target.closest("a[data-cta]");
    if (!a || oferta.contains(a) || a.closest("#saida")) return; // o aviso de saída também abre direto
    e.preventDefault();
    e.stopImmediatePropagation();
    // mesma marcação de clique que os botões já faziam
    var F = window.FUNIL;
    if (typeof etapa === "function") etapa("clique-comprar");
    if (F && (F.urlCheckoutKit() || F.config.checkoutProprio)) F.evento("CliqueComprar", { content_name: F.config.produto, value: (F.precos || {}).kit, currency: "BRL" }, true);
    var pop = a.closest("dialog");
    if (pop && pop.open) pop.close();
    partir();
  }, true);
})();
