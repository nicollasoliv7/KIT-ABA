/* Cartões vivos "o que tem dentro": usado na página principal e nas páginas de oferta. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // Nas páginas de oferta o trilho vem vazio (data-auto) e é montado aqui.
  const DADOS = [
    ["01-painel", "Seu kit abre no celular", "Seu kit abre no celular: registre a sessão com um toque e acompanhe o caso num lugar só. Exemplo fictício."],
    ["02-formulario-abc", "Formulário ABC", "Formulário ABC: o que veio antes, o que ele fez e o que veio depois. Exemplo fictício."],
    ["03-preferencias", "Do que ele mais gosta?", "Do que ele mais gosta? ofereça, anote a escolha e veja a ordem de preferência. Exemplo fictício."],
    ["04-pei-clinico", "PEI clínico", "PEI clínico: quem ele é, o que a família quer e por onde começar. Exemplo fictício."],
    ["05-plano-de-ensino", "Plano de ensino", "Plano de ensino: um plano por habilidade, claro para toda a equipe. Exemplo fictício."],
    ["06-plano-de-conduta", "Plano de conduta", "Plano de conduta: o combinado que toda a equipe consegue seguir. Exemplo fictício."],
    ["07-termos-e-prontuario", "Termos e prontuário", "Termos e prontuário: a parte formal do caso, reunida em uma pasta. Exemplo fictício."],
    ["08-assentimento", "Ele quer participar?", "Ele quer participar? registro de assentimento, com ou sem fala. Exemplo fictício."],
    ["09-folha-de-registro", "Folha de registro", "Folha de registro: uma letra por tentativa. Cabe na prancheta. Exemplo fictício."],
    ["10-relatorio-familia", "Relatório da família", "Relatório da família: uma ou duas páginas, sem sigla solta. Exemplo fictício."],
    ["11-bonus", "Mais 7 modelos", "Mais 7 modelos: folhas curtas para a sessão e para a escola. Exemplo fictício."],
    ["12-apoio-sintese", "Síntese da avaliação", "Síntese da avaliação: o que a avaliação mostrou, com as suas palavras. Exemplo fictício. Instrumentos VB-MAPP e Portage não incluídos."],
    ["13-apoio-metas-pei", "Da avaliação ao PEI", "Da avaliação ao PEI: cada dificuldade vira uma meta clara. Exemplo fictício. Instrumentos VB-MAPP e Portage não incluídos."],
    ["14-apoio-evolucao", "Evolução entre avaliações", "Evolução entre avaliações: compare a primeira avaliação com as próximas. Exemplo fictício. Instrumentos VB-MAPP e Portage não incluídos."],
    ["15-apoio-devolutiva", "Devolutiva à família", "Devolutiva à família: o resultado contado em palavras do dia a dia. Exemplo fictício. Instrumentos VB-MAPP e Portage não incluídos."],
    ["16-apoio-relatorio-objetivos", "Relatório e objetivos", "Relatório e objetivos: folhas-resumo, relatório e ideias de objetivos. Exemplo fictício. Instrumentos VB-MAPP e Portage não incluídos."]
  ];
  const auto = $("#vitrine[data-auto]");
  if (auto) {
    auto.innerHTML = '<button type="button" class="vitrine__seta vitrine__seta--ant" aria-label="Cartão anterior">&#8249;</button><ul class="vitrine__trilho" tabindex="0">' +
      DADOS.map(([f, t, alt]) => `<li class="vitrine__item"><button type="button" aria-label="Ampliar: ${t}"><img src="assets/dentro/${f}.webp" data-grande="assets/dentro/900/${f}.webp" width="600" height="800" alt="${alt}" loading="lazy" decoding="async"></button></li>`).join("") +
      '</ul><button type="button" class="vitrine__seta vitrine__seta--prox" aria-label="Próximo cartão">&#8250;</button>';
    auto.insertAdjacentHTML("afterend", '<dialog class="zoom" id="zoom" aria-label="Cartão ampliado"><button type="button" class="zoom__fechar" aria-label="Fechar">&#215;</button><img alt=""></dialog>');
  }
/* ---------- Vitrine "Veja o que tem dentro" ---------- */
function openTab(i) {
  $$("[data-parte]").forEach(d => d.open = +d.dataset.parte === i);
}
window.openTab = openTab; // usado pelo botão do quiz (script.js)
// Vale para as duas: "Veja o que tem dentro" e "Mais 7 bônus de registro".
["vitrine", "vitrineBonus"].forEach(id => {
  const caixa = document.getElementById(id);
  if (!caixa) return;
  const trilho = $(".vitrine__trilho", caixa);
  const originais = $$(".vitrine__item", trilho);
  const n = originais.length;
  const reduz = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Card vivo: janela + partes da arte que se preenchem em ordem (sem movimento se o aparelho pedir menos).
  if (!reduz.matches) {
    caixa.classList.add("vitrine--viva");
    originais.forEach(li => {
      const botao = $("button", li), img = $("img", botao);
      const apoio = (img.dataset.src || img.src).includes("apoio-"); // essas artes têm a faixa VB-MAPP/Portage
      // data-cortes: alturas (cartão de 480) onde começa cada parte que se preenche
      const cortes = img.dataset.cortes ? img.dataset.cortes.split(",").map(y => y / 0.6)
        : apoio ? [346, 436, 690, 800] : [308, 394, 690, 800];
      const tela = document.createElement("span");
      tela.className = "tela";
      tela.append(img);
      cortes.slice(0, -1).forEach((topo, i) => {
        const v = document.createElement("span");
        v.className = "veu veu--" + (i + 1);
        v.style.top = topo / 8 + "%";
        v.style.height = (cortes[i + 1] - topo + (i < cortes.length - 2 ? 3 : 0)) / 8 + "%"; // 3 a mais: sem fresta entre os véus
        v.setAttribute("aria-hidden", "true");
        v.innerHTML = "<i></i><i></i><i></i>";
        tela.append(v);
      });
      const barra = document.createElement("span"), selo = document.createElement("span");
      barra.className = "janela"; barra.innerHTML = "<i></i><i></i><i></i>";
      selo.className = "estado"; selo.innerHTML = "<span>Preenchendo…</span><span>Pronto ✓</span>";
      barra.setAttribute("aria-hidden", "true"); selo.setAttribute("aria-hidden", "true");
      botao.append(barra, tela, selo);
    });
  }
  // Uma cópia de cada lado deixa o carrossel sem fim.
  const copia = li => {
    const c = li.cloneNode(true);
    c.setAttribute("aria-hidden", "true");
    c.querySelector("button").tabIndex = -1;
    return c;
  };
  originais.slice().reverse().forEach(li => trilho.prepend(copia(li)));
  originais.forEach(li => trilho.append(copia(li)));
  const itens = $$(".vitrine__item", trilho);
  const alvo = i => itens[i].offsetLeft - (trilho.clientWidth - itens[i].offsetWidth) / 2;
  const atual = () => {
    let melhor = 0;
    itens.forEach((_, i) => { if (Math.abs(alvo(i) - trilho.scrollLeft) < Math.abs(alvo(melhor) - trilho.scrollLeft)) melhor = i; });
    return melhor;
  };
  const ir = (i, suave) => trilho.scrollTo({ left: alvo(i), behavior: suave && !reduz.matches ? "smooth" : "instant" });
  ir(n);
  // só o card do centro (e as cópias dele) se preenche
  let visto = false;
  const acender = () => {
    if (!visto) return;
    const k = atual() % n;
    itens.forEach((li, i) => li.classList.toggle("vivo", i % n === k));
  };
  new IntersectionObserver(es => { if (es[0].isIntersecting) { visto = true; acender(); } }, { threshold: .35 }).observe(trilho);
  window.addEventListener("resize", () => ir(atual()));

  let espera = null;
  trilho.addEventListener("scroll", () => {
    clearTimeout(espera);
    espera = setTimeout(() => {
      const i = atual();
      if (i < n) ir(i + n); else if (i >= 2 * n) ir(i - n);
      acender();
    }, 140);
  }, { passive: true });

  let visivel = false, pausaAte = 0, emCima = false;
  const pausar = () => { pausaAte = Date.now() + 6000; };
  ["pointerdown", "touchstart", "wheel", "keydown", "focusin"].forEach(e => caixa.addEventListener(e, pausar, { passive: true }));
  caixa.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") emCima = true; });
  caixa.addEventListener("pointerleave", () => { emCima = false; });
  new IntersectionObserver(es => { visivel = es[0].isIntersecting; }, { threshold: .4 }).observe(caixa);
  setInterval(() => {
    if (!visivel || emCima || document.hidden || reduz.matches || zoom.open || Date.now() < pausaAte) return;
    ir(atual() + 1, true);
  }, 5000);

  $(".vitrine__seta--ant", caixa).addEventListener("click", () => { pausar(); ir(atual() - 1, true); });
  $(".vitrine__seta--prox", caixa).addEventListener("click", () => { pausar(); ir(atual() + 1, true); });

  const zoom = document.getElementById("zoom");
  trilho.addEventListener("click", e => {
    const img = e.target.closest("button")?.querySelector("img");
    if (!img) return;
    pausar();
    const grande = $("img", zoom);
    grande.src = img.dataset.grande || img.src;
    grande.alt = img.alt;
    zoom.showModal();
  });
  zoom.addEventListener("click", e => { if (e.target.tagName !== "IMG") zoom.close(); });
  zoom.addEventListener("close", pausar);
});
})();
