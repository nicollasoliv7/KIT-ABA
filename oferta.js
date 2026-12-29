/* ===== Contagem regressiva e saída do funil =====
   Página principal (12 min) -> saiu sem comprar -> downsell.html (8 min) -> recusou -> oferta.html (5 min) -> recusou -> fim.
   Cada redirecionamento acontece no máximo uma vez por sessão. Quem já comprou nunca vê as duas páginas. */
(function () {
  var F = window.FUNIL;
  var pagina = document.body.getAttribute("data-funil") || "lp";
  var MINUTOS = { lp: 12, downsell: 8, volta: 5 }[pagina];

  function ler(s, k) { try { return window[s].getItem(k); } catch (e) { return null; } }
  function marcar(s, k, v) { try { window[s].setItem(k, v || "1"); } catch (e) {} }

  /* ---------- Contagem regressiva ----------
     O prazo fica guardado no aparelho, para recarregar não reiniciar o relógio (vale por 24 h).
     [PENDENTE] decidir se o preço muda quando zera. Hoje não muda. */
  var CHAVE = "kit_prazo_" + pagina;
  var faixa = document.getElementById("urgencia");
  var tempo = document.getElementById("urgTempo");
  var fim = Number(ler("localStorage", CHAVE)) || 0, timer = 0;
  if (!fim || Date.now() - fim > 864e5) {
    fim = Date.now() + MINUTOS * 60000;
    marcar("localStorage", CHAVE, String(fim));
  }
  function relogio() {
    var s = Math.max(0, Math.round((fim - Date.now()) / 1000));
    if (s === 0) { clearInterval(timer); faixa.textContent = "Garanta seu kit agora"; return; }
    tempo.textContent = ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + (s % 60)).slice(-2);
  }
  timer = setInterval(relogio, 1000);
  relogio();

  /* ---------- Saída pelo botão voltar ---------- */
  var saindo = false;
  var comprou = ler("localStorage", "kit_comprou") === "1";
  var destino = pagina === "lp" ? "downsell.html" : pagina === "downsell" ? "oferta.html" : "";
  var visto = destino === "downsell.html" ? "kit_ds" : "kit_br";
  if (pagina === "downsell") marcar("sessionStorage", "kit_ds");
  if (pagina === "volta") marcar("sessionStorage", "kit_br");

  // "Não, obrigado": leva ao próximo passo; se ele já foi visto nesta sessão, encerra na página principal.
  var nao = document.querySelector("[data-recusa]");
  if (nao) {
    var alvo = destino && !ler("sessionStorage", visto) ? destino : "index.html";
    nao.href = F ? F.urlComUtmInterna(alvo) : alvo;
    // Troca a entrada do histórico: depois de recusar, "voltar" sai do site em vez de reabrir a oferta.
    nao.addEventListener("click", function (e) {
      e.preventDefault();
      var ir = function () { location.replace(nao.href); };
      if (!(history.state && history.state.kitTopo)) return ir();
      saindo = true;
      addEventListener("popstate", ir, { once: true });
      history.back();
    });
  }

  if (!destino || comprou || ler("sessionStorage", visto)) return;
  if (!(history.state && history.state.kitTopo)) {
    history.replaceState({ kitBase: true }, "");
    history.pushState({ kitTopo: true }, "");
  }
  // Links internos (#quiz, #oferta) disparam popstate sem estado e são ignorados.
  addEventListener("popstate", function (e) {
    if (saindo || !e.state || !e.state.kitBase) return;
    // Com o checkout aberto, "voltar" só fecha o checkout.
    var ck = document.querySelector("dialog.ck[open]");
    if (ck) { ck.close(); history.pushState({ kitTopo: true }, ""); return; }
    if (ler("sessionStorage", visto) || ler("localStorage", "kit_comprou")) { history.back(); return; }
    marcar("sessionStorage", visto);
    location.replace(F ? F.urlComUtmInterna(destino) : destino);
  });
})();
