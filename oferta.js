/* ===== Contagem regressiva e saída (botão voltar e pop-up) ===== */
(function () {
  var F = window.FUNIL;
  // A página de saída (oferta.html) tem prazo próprio de 5 minutos; quando acaba, volta ao preço normal.
  var naSaida = !!document.querySelector(".volta");
  var MINUTOS = naSaida ? 5 : 12;
  var CHAVE = naSaida ? "kit_prazo_saida" : "kit_prazo";

  /* ---------- Contagem regressiva ----------
     O prazo fica guardado no aparelho, para recarregar a página não reiniciar o relógio (vale por 24 h). */
  var faixa = document.getElementById("urgencia");
  var tempo = document.getElementById("urgTempo");
  var fim = 0, timer = 0;
  try { fim = Number(localStorage.getItem(CHAVE)) || 0; } catch (e) {}
  if (!fim || Date.now() - fim > 864e5) {
    fim = Date.now() + MINUTOS * 60000;
    try { localStorage.setItem(CHAVE, String(fim)); } catch (e) {}
  }
  function relogio() {
    var s = Math.max(0, Math.round((fim - Date.now()) / 1000));
    if (s === 0) {
      clearInterval(timer);
      if (naSaida) encerrar(); else faixa.textContent = "Garanta seu kit agora";
      return;
    }
    tempo.textContent = ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + (s % 60)).slice(-2);
  }
  function encerrar() {
    window.KIT_ENCERRADA = true;
    faixa.textContent = "Condição especial encerrada";
    var url = F && F.montarUrlCheckout(F.config.checkout.kit);
    document.querySelector(".volta__tag").textContent = "O kit continua disponível";
    document.querySelector(".volta h1").textContent = "Leve o Kit ABA completo por R$\u00a017";
    document.querySelector(".volta__preco s").hidden = true;
    document.querySelector(".volta__preco strong").textContent = "R$\u00a017,00";
    document.title = "Kit ABA completo";
    document.querySelectorAll("[data-oferta]").forEach(function (a) {
      a.textContent = "Quero o kit por R$\u00a017";
      // troca o link depois do script da página, que roda em seguida
      setTimeout(function () { if (url) a.href = url; }, 0);
    });
  }
  timer = setInterval(relogio, 1000);
  relogio();

  /* ---------- Pop-up de saída (botão voltar no celular, mouse saindo no computador) ---------- */
  var caixa = document.getElementById("saida");
  var botao = document.getElementById("saidaBtn");
  if (!F || !caixa || typeof caixa.showModal !== "function") return;
  var url = F.montarUrlCheckout((F.config.checkout || {}).saida);
  if (!url) return;
  botao.href = url;

  function jaViu() { try { return sessionStorage.getItem("kit_saida") === "1"; } catch (e) { return false; } }
  function mostrar() {
    if (caixa.open) return;
    try { sessionStorage.setItem("kit_saida", "1"); } catch (e) {}
    var video = document.querySelector("#player video");
    if (video) video.pause();
    caixa.showModal();
    F.evento("VerOfertaSaida", {}, true);
  }
  caixa.querySelectorAll("[data-fechar]").forEach(function (b) {
    b.addEventListener("click", function () { caixa.close(); });
  });
  botao.addEventListener("click", function () {
    F.evento("CliqueComprar", { content_name: "Oferta de saída", value: 12.9, currency: "BRL" }, true);
  });

  if (jaViu()) return;

  // Botão voltar: cria um passo extra no histórico; o primeiro "voltar" leva para oferta.html.
  // Links internos (#quiz, #oferta) disparam popstate sem estado e são ignorados.
  if (!(history.state && history.state.kitTopo)) {
    history.replaceState({ kitBase: true }, "");
    history.pushState({ kitTopo: true }, "");
  }
  addEventListener("popstate", function (e) {
    if (!e.state || !e.state.kitBase) return;
    if (jaViu()) { history.back(); return; }
    try { sessionStorage.setItem("kit_saida", "1"); } catch (err) {}
    location.replace(F.urlComUtmInterna("oferta.html"));
  });

  var inicio = Date.now();
  document.addEventListener("mouseout", function (e) {
    if (!e.relatedTarget && e.clientY <= 0 && Date.now() - inicio > 3000 && !jaViu()) mostrar();
  });
})();
