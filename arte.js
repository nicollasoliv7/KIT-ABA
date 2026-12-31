/* Arte do topo de kit.html: o aplicativo no centro e os materiais girando em volta. Arraste para o lado. */
(function () {
  var palco = document.getElementById("arte");
  if (!palco) return;
  var cartas = [].slice.call(palco.querySelectorAll(".arte__carta"));
  var telas = [].slice.call(palco.querySelectorAll(".arte__fone img"));
  var nome = palco.querySelector(".arte__tela");
  var reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  var passo = 2 * Math.PI / cartas.length;
  var giro = 0, alvo = null, visivel = true, pausa = 0, antes = 0, arrasto = null, moveu = 0, tela = 0;

  function desenhar() {
    var w = palco.clientWidth, raio = Math.min(w * .37, 190);
    cartas.forEach(function (c, i) {
      var a = i * passo + giro, frente = (Math.cos(a) + 1) / 2; // 0 = atrás, 1 = na frente
      var x = Math.sin(a) * raio, y = Math.cos(a) * 92 + 34, s = .62 + frente * .53;
      c.style.transform = "translate(-50%,-50%) translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) rotate(" + (Math.sin(a) * 9).toFixed(1) + "deg) scale(" + s.toFixed(3) + ")";
      c.style.zIndex = Math.cos(a) > 0 ? 20 + Math.round(frente * 10) : 1 + Math.round(frente * 8); // o celular fica no 15
      c.style.filter = "brightness(" + (.6 + frente * .4).toFixed(2) + ")";
    });
  }
  function quadro(agora) {
    var dt = Math.min(64, agora - antes || 16); antes = agora;
    if (visivel && !arrasto) {
      if (alvo !== null) {
        giro += (alvo - giro) * Math.min(1, dt / 140);
        if (Math.abs(alvo - giro) < .002) { giro = alvo; alvo = null; }
        desenhar();
      } else if (!reduz && agora > pausa) { giro -= dt * .00028; desenhar(); }
    }
    requestAnimationFrame(quadro);
  }
  function segurar() { pausa = performance.now() + 3500; }

  palco.addEventListener("pointerdown", function (e) { arrasto = { x: e.clientX, giro: giro }; moveu = 0; alvo = null; });
  addEventListener("pointermove", function (e) {
    if (!arrasto) return;
    var dx = e.clientX - arrasto.x; moveu = Math.max(moveu, Math.abs(dx));
    giro = arrasto.giro + dx * .011; desenhar();
  }, { passive: true });
  function soltar() { if (!arrasto) return; arrasto = null; if (moveu > 8) alvo = Math.round(giro / passo) * passo; segurar(); }
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);
  // Toque numa carta (sem arrastar) traz ela para a frente.
  cartas.forEach(function (c, i) {
    c.addEventListener("click", function () {
      if (moveu > 8) return;
      var d = -i * passo - giro;
      alvo = giro + Math.atan2(Math.sin(d), Math.cos(d));
      segurar();
    });
  });

  if (window.IntersectionObserver) new IntersectionObserver(function (e) { visivel = e[0].isIntersecting; }).observe(palco);
  addEventListener("resize", desenhar);
  if (!reduz) setInterval(function () {
    if (!visivel || document.hidden) return;
    telas[tela].classList.remove("on");
    tela = (tela + 1) % telas.length;
    telas[tela].classList.add("on");
    nome.textContent = telas[tela].dataset.nome;
  }, 2600);
  desenhar();
  requestAnimationFrame(quadro);
})();
