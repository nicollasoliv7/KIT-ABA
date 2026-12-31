/* Cards animados do funil: telas do painel, bônus, passos e o programa do upsell. */
(function () {
  var reduz = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function todos(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  // Repete "passo" enquanto o bloco está na tela. Devolve a função que pausa depois de um toque.
  function repetir(el, ms, passo) {
    var visivel = false, pausa = 0;
    if (reduz || !window.IntersectionObserver) return function () {};
    new IntersectionObserver(function (e) { visivel = e[0].isIntersecting; }, { threshold: .35 }).observe(el);
    setInterval(function () { if (visivel && !document.hidden && Date.now() > pausa) passo(); }, ms);
    return function () { pausa = Date.now() + 8000; };
  }

  var TELAS = [
    ["hoje", "Hoje", "Veja o próximo passo do caso"],
    ["sessao", "Sessão", "Confira e registre a sessão"],
    ["pei", "PEI", "Preencha o PEI campo por campo"],
    ["evolucao", "Evolução", "Acompanhe o gráfico de cada objetivo"],
    ["materiais", "Materiais", "Ache o documento pela busca"]
  ];
  todos("[data-tour]").forEach(function (caixa) {
    caixa.className = "tour";
    caixa.innerHTML = '<p class="tour__legenda"></p><div class="tour__fone">' +
      TELAS.map(function (t) { return '<img src="assets/app/' + t[0] + '.webp" width="600" height="1200" loading="lazy" alt="Tela ' + t[1] + ' do painel, com um caso fictício">'; }).join("") +
      '</div><div class="tour__abas" role="group" aria-label="Telas do painel">' +
      TELAS.map(function (t) { return '<button type="button">' + t[1] + "</button>"; }).join("") +
      '</div><p class="tour__nota">Telas reais do painel, com um caso fictício.</p>';
    var fotos = todos("img", caixa), botoes = todos("button", caixa), legenda = caixa.querySelector(".tour__legenda"), i = 0;
    function ir(n) {
      i = (n + TELAS.length) % TELAS.length;
      fotos.forEach(function (f, k) { f.classList.toggle("on", k === i); });
      botoes.forEach(function (b, k) { b.setAttribute("aria-pressed", k === i); });
      legenda.textContent = TELAS[i][2];
    }
    ir(0);
    var pausar = repetir(caixa, 2600, function () { ir(i + 1); });
    botoes.forEach(function (b, k) { b.addEventListener("click", function () { pausar(); ir(k); }); });
    caixa.querySelector(".tour__fone").addEventListener("click", function () { pausar(); ir(i + 1); });
  });

  var BONUS = [
    ["1-preferencias", "Avaliação de preferências descritiva"], ["2-evolucao-diaria", "Ficha de evolução diária"],
    ["3-duracao", "Folha de dados de duração"], ["4-frequencia", "Folha de dados de frequência"],
    ["5-intervalo", "Folha de dados por intervalo"], ["6-registro-manual", "Modelo de registro manual"],
    ["7-relatorio-escolar", "Solicitação de relatório escolar"]
  ];
  todos("[data-bonus]").forEach(function (caixa) {
    caixa.className = "faixa";
    caixa.tabIndex = 0;
    caixa.setAttribute("role", "region");
    caixa.setAttribute("aria-label", "Os 7 bônus. Arraste para o lado.");
    caixa.innerHTML = BONUS.map(function (b) { return '<img src="assets/bonus/' + b[0] + '.webp" width="600" height="800" loading="lazy" alt="Bônus: ' + b[1] + '">'; }).join("");
    var pausar = repetir(caixa, 2800, function () {
      var passo = caixa.firstElementChild.offsetWidth + 12;
      var fim = caixa.scrollLeft + caixa.clientWidth >= caixa.scrollWidth - 8;
      caixa.scrollTo({ left: fim ? 0 : caixa.scrollLeft + passo, behavior: "smooth" });
    });
    ["pointerdown", "touchstart", "wheel", "keydown"].forEach(function (e) { caixa.addEventListener(e, pausar, { passive: true }); });
  });

  // Upsell: a folha do programa se preenche junto com as abas.
  todos("[data-prog]").forEach(function (caixa) {
    var botoes = todos(".prog__abas button", caixa), partes = todos(".folha li", caixa), i = 0;
    if (!partes.length) return;
    function marcar(n) { i = n; partes.forEach(function (li, k) { li.className = k < n ? "feito" : k === n ? "feito agora" : ""; }); }
    var pausar = repetir(caixa, 2200, function () { botoes[(i + 1) % botoes.length].click(); });
    botoes.forEach(function (b, k) { b.addEventListener("click", function (e) { if (e.isTrusted) pausar(); marcar(k); }); });
    marcar(0);
  });

  // Upsell: botão no topo faz o mesmo que o "Sim" de baixo e leva até o Pix.
  todos("[data-sim-topo]").forEach(function (a) {
    var sim = document.getElementById("sim");
    if (!sim || sim.hidden) { a.hidden = true; return; }
    a.addEventListener("click", function (e) {
      e.preventDefault();
      sim.click();
      sim.scrollIntoView({ block: "start", behavior: reduz ? "auto" : "smooth" });
    });
  });
})();
