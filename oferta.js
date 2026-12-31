/* =====================================================================
   CONTAGEM REGRESSIVA E SAÍDA DO FUNIL — index.html, downsell.html e oferta.html
   Fluxo: lp -> (saiu) -> downsell.html (R$ 27) -> (recusou) -> oferta.html (R$ 19) -> fim.
   Cada redirecionamento acontece no máximo uma vez por sessão. Quem já comprou
   (localStorage "kit_comprou") nunca vê as duas páginas de saída.

   TIMER: na página principal (data-funil="lp") é um timer de SESSÃO de 20 min
   que reinicia a cada carregamento. Em downsell/oferta o prazo continua salvo
   no aparelho (não reinicia ao recarregar; vale por 24 h), como antes.

   SAÍDA (LP, downsell e oferta, desktop):
   - mouse saindo pelo topo -> pop-up #saida da própria página (uma vez por página na sessão);
   - beforeunload -> aviso nativo, só no LP, uma vez por sessão.
   ===================================================================== */
(function () {
  var F = window.FUNIL;
  var pagina = document.body.getAttribute("data-funil") || "lp";
  var MINUTOS = { lp: 20, downsell: 8, volta: 5 }[pagina];
  var TOTAL = MINUTOS * 60;
  var timerSessao = pagina === "lp";
  // Cada estrutura tem suas páginas de saída e suas marcas: uma nunca leva à outra.
  var estatica = document.body.getAttribute("data-trilha") === "estatica" || /^\/kit(\.html)?$/.test(location.pathname);
  var S = estatica ? "_est" : "";
  var PAG = estatica ? { inicio: "kit.html", ds: "kit-27.html", volta: "kit-19.html" } : { inicio: "index.html", ds: "downsell.html", volta: "oferta.html" };

  function ler(s, k) { try { return window[s].getItem(k); } catch (e) { return null; } }
  function marcar(s, k, v) { try { window[s].setItem(k, v || "1"); } catch (e) {} }

  /* ---------- Contagem regressiva com barra de progresso ---------- */
  var CHAVE = "kit_prazo_" + pagina + S;
  var faixa = document.getElementById("urgencia");
  var tempo = document.getElementById("urgTempo");
  var barra = document.getElementById("urgBar");
  var fim = 0, timer = 0;
  if (timerSessao) {
    try { localStorage.removeItem(CHAVE); } catch (e) {}
    fim = Date.now() + TOTAL * 1000; // reinicia ao recarregar
  } else {
    fim = Number(ler("localStorage", CHAVE)) || 0;
    if (!fim || Date.now() - fim > 864e5) {
      fim = Date.now() + TOTAL * 1000;
      marcar("localStorage", CHAVE, String(fim));
    }
  }

  function encerrarSessao() {
    // LP: o prazo da sessão acabou, mas os botões continuam levando ao kit por R$ 37.
    if (faixa) faixa.innerHTML = 'Oferta desta sessão encerrada — <strong>garanta o seu por R$&nbsp;37</strong>';
    var avisos = document.querySelectorAll("[data-sessao-aviso]");
    for (var i = 0; i < avisos.length; i++) {
      avisos[i].textContent = "O prazo desta sessão acabou. O valor de R$ 37 só vale se a compra for finalizada agora — ao sair, expira.";
    }
  }

  function relogio() {
    var s = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
    if (tempo) tempo.textContent = ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + (s % 60)).slice(-2);
    if (barra) barra.style.transform = "scaleX(" + (s / TOTAL).toFixed(4) + ")";
    if (s <= 0) {
      clearInterval(timer);
      if (timerSessao) encerrarSessao();
      else if (faixa) faixa.textContent = "Garanta seu kit agora";
    }
  }
  timer = setInterval(relogio, 1000);
  relogio();

  /* ---------- Saída pelo botão voltar ---------- */
  var saindo = false;
  var saindoDoFunil = false; // navegação interna (recusa/redirecionamento): não dispara beforeunload
  var comprou = ler("localStorage", "kit_comprou") === "1";
  // Na principal, se o downsell já foi visto nesta aba, o "voltar" leva à última oferta (e não à página anterior).
  var destino = pagina === "lp" ? (ler("sessionStorage", "kit_ds" + S) ? PAG.volta : PAG.ds) : pagina === "downsell" ? PAG.volta : "";
  var visto = (destino === PAG.ds ? "kit_ds" : "kit_br") + S;
  if (pagina === "downsell") marcar("sessionStorage", "kit_ds" + S);
  if (pagina === "volta") marcar("sessionStorage", "kit_br" + S);

  // "Não, obrigado": leva ao próximo passo; se ele já foi visto nesta sessão, encerra na página principal.
  var nao = document.querySelector("[data-recusa]");
  if (nao) {
    var alvo = destino && !ler("sessionStorage", visto) ? destino : PAG.inicio;
    nao.href = F ? F.urlComUtmInterna(alvo) : alvo;
    // Troca a entrada do histórico: depois de recusar, "voltar" sai do site em vez de reabrir a oferta.
    nao.addEventListener("click", function (e) {
      e.preventDefault();
      saindoDoFunil = true;
      var ir = function () { location.replace(nao.href); };
      if (!(history.state && history.state.kitTopo)) return ir();
      saindo = true;
      addEventListener("popstate", ir, { once: true });
      history.go(history.state.kitTopo === 2 ? -2 : -1);
    });
  }

  var funilAtivo = !!destino && !comprou && !ler("sessionStorage", visto);
  if (funilAtivo) {
    if (!(history.state && history.state.kitTopo)) {
      history.replaceState({ kitBase: true }, "");
      history.pushState({ kitTopo: 1 }, "");
    }
    // O iPhone ignora, no "voltar", entradas criadas sem toque. No primeiro toque, cria outra, já válida.
    var inicioToque = null;
    var armar = function () {
      if (saindo || !history.state || history.state.kitTopo !== 1) return;
      history.pushState({ kitTopo: 2 }, "");
      armado = true;
    };
    document.addEventListener("touchstart", function (e) { inicioToque = e.changedTouches[0]; }, { capture: true, passive: true });
    document.addEventListener("touchend", function (e) {
      var t = e.changedTouches[0];
      // Rolar a tela não conta como toque para o navegador.
      if (inicioToque && Math.abs(t.clientX - inicioToque.clientX) < 10 && Math.abs(t.clientY - inicioToque.clientY) < 10) armar();
    }, { capture: true, passive: true });
    document.addEventListener("click", armar, true);
    document.addEventListener("keydown", armar, true);
    var armado = !!(history.state && history.state.kitTopo === 2); // já vale depois de recarregar
    // Links internos (#quiz, #oferta) disparam popstate sem estado e são ignorados.
    addEventListener("popstate", function (e) {
      if (saindo || !e.state || !(e.state.kitBase || (armado && e.state.kitTopo === 1))) return;
      // Com o checkout aberto, "voltar" volta um passo; no primeiro passo, só fecha o checkout.
      var ck = document.querySelector("dialog.ck[open]");
      if (ck) { if (ck.dispatchEvent(new Event("ck-voltar", { cancelable: true }))) ck.close(); history.pushState({ kitTopo: 2 }, ""); armado = true; return; }
      if (ler("sessionStorage", visto) || ler("localStorage", "kit_comprou")) { history.back(); return; }
      saindoDoFunil = true; // não dispara o beforeunload nesta navegação interna
      marcar("sessionStorage", visto);
      location.replace(F ? F.urlComUtmInterna(destino) : destino);
    });
  }

  /* ---------- Pop-up de saída (LP, downsell e oferta) + beforeunload (só no LP) ---------- */
  if (comprou) return;

  function chaveSaida() { return pagina === "lp" ? "kit_saida" + S : (pagina === "downsell" ? "kit_saida_ds" : "kit_saida_br") + S; }
  function jaViuSaida() { return ler("sessionStorage", chaveSaida()) === "1"; }
  function marcarSaidaVista() { marcar("sessionStorage", chaveSaida()); }
  function modalAberto() { return !!document.querySelector("dialog[open]"); }

  var caixa = document.getElementById("saida");
  var inicio = Date.now();
  if (caixa && typeof caixa.showModal === "function") {
    caixa.querySelectorAll("[data-fechar]").forEach(function (b) {
      b.addEventListener("click", function () { caixa.close(); });
    });
    // Mesmo gatilho da página principal: mouse saindo pelo topo, depois de 3 s, uma vez por página na sessão.
    document.addEventListener("mouseout", function (e) {
      if (e.relatedTarget || e.clientY > 0) return;
      if (Date.now() - inicio < 3000 || jaViuSaida() || modalAberto() || caixa.open) return;
      marcarSaidaVista();
      var video = document.querySelector("#player video");
      if (video) video.pause();
      caixa.showModal();
      if (F) F.evento("VerOfertaSaida", {}, true);
    });
  }

  // Clique em qualquer CTA de compra: fecha o pop-up (se aberto) e marca que o usuário está indo comprar.
  var indoComprar = false;
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[data-cta], a[data-oferta]") : null;
    if (!a) return;
    indoComprar = true;
    if (caixa && caixa.open) caixa.close();
  }, true);

  // O aviso nativo beforeunload continua só na página principal (LP).
  if (pagina !== "lp") return;

  /* beforeunload: último aviso ao fechar/recarregar a aba.
     Cuidados para não irritar:
     - só em computador (mouse/trackpad);
     - só depois de 25 s na página e de rolar pelo menos 25% do conteúdo;
     - uma vez por sessão; nunca se o pop-up já apareceu, há modal aberto,
       o usuário clicou em comprar ou está navegando pelo próprio funil. */
  var saidaNativa = false;
  addEventListener("beforeunload", function (e) {
    if (saidaNativa || saindoDoFunil || indoComprar || jaViuSaida() || modalAberto()) return;
    if (!matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    if (Date.now() - inicio < 25000) return;
    var rolavel = document.documentElement.scrollHeight - innerHeight;
    if (rolavel <= 0 || (scrollY || document.documentElement.scrollTop) / rolavel < 0.25) return;
    saidaNativa = true;
    e.preventDefault();
    e.returnValue = "A oferta de R$ 37 é válida somente se você finalizar a compra agora. Ao sair, ela expira.";
    return e.returnValue;
  });
})();
