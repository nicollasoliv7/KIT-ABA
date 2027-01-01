/* Botões de compra acima da oferta: só descem até a oferta.
   O checkout abre no botão da própria oferta, depois de a pessoa ver preço e o que vem no kit.
   Vale na página principal, no quiz e na página estática. */
(function () {
  var oferta = document.getElementById("oferta");
  if (!oferta) return;

  function topoDoSite() {
    var t = document.querySelector(".top");
    return t ? t.offsetHeight : 0;
  }
  function irParaOferta() {
    // Para no preço e no botão da oferta, não só no começo da seção.
    var alvo = oferta.querySelector("a[data-cta], a[data-oferta]") || oferta;
    var y = Math.max(0, alvo.getBoundingClientRect().top + scrollY - topoDoSite() - Math.round(innerHeight * 0.28));
    var suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollTo({ top: y, behavior: suave ? "smooth" : "auto" });
    if (!alvo.hasAttribute("tabindex")) alvo.setAttribute("tabindex", "-1");
    alvo.focus({ preventScroll: true });
  }

  // Captura no window: roda antes do checkout.js e do script.js, então este clique não abre o pagamento.
  addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-cta]");
    if (!a || oferta.contains(a) || (a.closest && a.closest("#saida"))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (typeof window.etapa !== "function") {
      window.etapa = function (nome) {
        try { if (sessionStorage.getItem("etapa_" + nome)) return; sessionStorage.setItem("etapa_" + nome, "1"); } catch (e) {}
        try { if (window.va) window.va("pageview", { route: "/etapa/" + nome, path: "/etapa/" + nome }); } catch (e) {}
      };
    }
    window.etapa("clique-ver-oferta");
    var pop = a.closest("dialog");
    if (pop && pop.open) pop.close();
    irParaOferta();
  }, true);
})();
