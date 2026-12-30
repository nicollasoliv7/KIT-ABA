/* ===== VÍDEO: edite aqui ===== */
const VIDEO_SRC = "assets/vsl-v7-20261230f.mp4";   // ex.: "assets/vsl-20261224.mp4" ou "https://www.youtube.com/embed/ID"
const VIDEO_POSTER = "assets/vsl-capa-v7.webp"; // ex.: "assets/vsl-capa.jpg"
// No celular entra a versão em pé (4:5), com o mesmo áudio.
const VSL_CELULAR = window.matchMedia("(max-width: 47.99rem)").matches;
const VSL_SRC = VSL_CELULAR ? "assets/vsl-v7-20261230f-cel.mp4" : VIDEO_SRC;
const VSL_CAPA = VSL_CELULAR ? "assets/vsl-capa-v7-4x5.webp" : VIDEO_POSTER;
const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/* O link de checkout fica em config.js */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Checkout: links "#" marcados com data-cta apontam para a compra.
// O link vem de checkout.kit (config.js).
const F = window.FUNIL || { configurado: () => false, evento: () => {}, urlCheckoutKit: () => "", config: {} };
const URL_KIT = F.urlCheckoutKit(); // bumps: oferecidos dentro do checkout da Perfect Pay
const temCheckout = !!URL_KIT || !!F.config.checkoutProprio;

function etapa(nome) {
  try {
    const chave = "etapa_" + nome;
    if (sessionStorage.getItem(chave)) return;
    sessionStorage.setItem(chave, "1");
  } catch (e) {}
  try {
    if (typeof window.va === "function") window.va("pageview", { route: "/etapa/" + nome, path: "/etapa/" + nome });
  } catch (e) {}
}

$$('a[data-cta][href="#"]').forEach(a => {
  if (URL_KIT) { a.href = URL_KIT; a.rel = "noopener"; }
  // Clique em comprar: evento personalizado. O InitiateCheckout é enviado pelo checkout da Perfect Pay com o mesmo pixel;
  // a página não envia InitiateCheckout para não contar duas vezes.
  a.addEventListener("click", () => {
    if (window.KIT_AUTO) return; // clique automático do trajeto até o checkout
    etapa("clique-comprar");
    if (temCheckout) F.evento("CliqueComprar", { content_name: F.config.produto, value: (F.precos || {}).kit, currency: "BRL" }, true);
  });
});

// E-mail de suporte: as linhas só aparecem quando emailSuporte estiver preenchido em config.js.
if (F.configurado((F.config || {}).emailSuporte)) {
  $("#faqSuporte").hidden = false;
  $("#footSuporte").hidden = false;
}

// ViewContent sai do funil.js (vale para todas as páginas de venda).

/* ---------- Quiz ---------- */
// Perguntas e respostas escritas com as palavras do público (pesquisa de comentários de 29/12).
const Q = [
  { q: "Chegou uma criança nova. Como você começa a documentação?",
    o: [["Monto tudo do zero", "Montar do zero toma tempo antes mesmo de o atendimento começar."],
        ["Procuro um modelo na internet ou em grupo", "Modelo solto da internet raramente conversa com o resto do caso."],
        ["Reaproveito o arquivo de outro caso", "Reaproveitar arquivo antigo pede apagar e conferir tudo de novo."],
        ["Já tenho um padrão, mas quero melhorar", "Você já tem um caminho; os modelos servem para completar o que falta."]] },
  { q: "Quanto da sua semana vai embora com papelada?",
    o: [["Menos de 1 hora", 1], ["De 1 a 3 horas", 2], ["De 3 a 6 horas", 4.5], ["Mais de 6 horas", 8]] },
  { q: "O que mais pesa hoje?",
    o: [["Saber o que perguntar e anotar na anamnese e na avaliação", 0],
        ["Sentar para escrever o PEI e o plano de ensino", 1],
        ["Fazer plano de conduta, termos e prontuário", 2],
        ["Registrar a sessão e enxergar a evolução", 3]] },
  { q: "Onde você atende?",
    o: [["Em clínica ou consultório", "O relatório para a família ajuda a explicar o andamento sem sigla solta."],
        ["Na escola, como AT, apoio ou AEE", "Há PEI educacional e relatório para a escola. Adapte ao modelo da sua rede."],
        ["Na clínica e na escola", "Há PEI clínico e PEI educacional, para não misturar os dois."],
        ["Estou começando agora", "Os mini guias de PEI mostram o passo a passo. Eles não substituem supervisão."]] }
];
const FOCUS = [
  { tag: "Avaliação", title: "Comece pelas perguntas certas",
    text: "Com a anamnese e os formulários de avaliação já montados, você não parte da folha em branco: os campos mostram o que perguntar e anotar antes do PEI.",
    mod: "parte Avaliação", tab: 0 },
  { tag: "PEI e plano de ensino", title: "Comece por um modelo de PEI",
    text: "Você sabe o que ensinar. O que come o tempo é montar o documento. Abra o modelo, veja o exemplo preenchido e escreva só o que é do seu caso.",
    mod: "parte Planejamento e ensino", tab: 1 },
  { tag: "Parte formal", title: "Tenha um padrão para a parte formal",
    text: "Plano de conduta, termos e prontuário pedem cuidado. Os modelos dão o ponto de partida para você adaptar, e os termos devem passar por revisão jurídica.",
    mod: "parte Intervenção e manejo", tab: 2 },
  { tag: "Registro", title: "Leve a folha de registro pronta para a sessão",
    text: "Folha para 1, 2 ou 3 alvos e duas planilhas em Excel, para o registro sair do caderno solto e você acompanhar a evolução no mesmo formato.",
    mod: "parte Registro e monitoramento", tab: 3 }
];

const ans = [];
let step = 0;
const el = id => document.getElementById(id);
const box = el("quizBox");

function renderQ() {
  const d = Q[step];
  el("quizProg").style.width = (step / Q.length * 100) + "%";
  el("quizStep").textContent = `Pergunta ${step + 1} de ${Q.length}`;
  el("quizQ").textContent = d.q;
  const wrap = el("quizOpts");
  wrap.innerHTML = "";
  d.o.forEach(([label], i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "opt" + (ans[step] === i ? " is-on" : "");
    b.textContent = label;
    b.addEventListener("click", () => {
      ans[step] = i;
      $$(".opt", wrap).forEach(x => x.classList.remove("is-on"));
      b.classList.add("is-on");
      setTimeout(next, 260);
    });
    wrap.appendChild(b);
  });
  el("quizBack").hidden = step === 0;
}
function next() {
  if (step < Q.length - 1) { step++; renderQ(); } else showResult();
}
function showResult() {
  el("quizProg").style.width = "100%";
  ["quizStep", "quizQ", "quizOpts", "quizBack"].forEach(id => el(id).hidden = true);
  const hours = Q[1].o[ans[1]][1];
  const f = FOCUS[Q[2].o[ans[2]][1]];
  el("resTag").textContent = f.tag;
  el("resTitle").textContent = f.title;
  el("resText").textContent = `${Q[0].o[ans[0]][1]} ${f.text}`;
  el("resPerfil").textContent = Q[3].o[ans[3]][1];
  el("resTime").textContent = hours <= 1
    ? "Você gasta pouco tempo com papelada. Aqui o ganho é manter o mesmo padrão quando a agenda encher."
    : `Você marcou ${Q[1].o[ans[1]][0].toLowerCase()} por semana. Com o modelo pronto, sobra para você a parte que é sua: pensar no caso e preencher.`;
  const btn = el("resModBtn");
  btn.textContent = f.mod;
  btn.onclick = () => { openTab(f.tab); el("kit").scrollIntoView({ behavior: "smooth" }); };
  el("quizRes").hidden = false;
  el("resTitle").focus({ preventScroll: true });
}
el("quizBack").addEventListener("click", () => { if (step > 0) { step--; renderQ(); } });
el("quizRestart").addEventListener("click", () => {
  ans.length = 0; step = 0;
  el("quizRes").hidden = true;
  ["quizStep", "quizQ", "quizOpts"].forEach(id => el(id).hidden = false);
  renderQ();
});
renderQ();

/* ---------- Mini VSL ---------- */
const player = el("player");
const playBtn = el("playBtn");
const playerStatus = el("playerStatus");
let vslVideo = null;
let vslStarted = false;

function mostrarStatus(texto) {
  if (!playerStatus) return;
  playerStatus.hidden = !texto;
  playerStatus.textContent = texto || "";
}

function ligarVideo(video) {
  video.addEventListener("playing", () => {
    player.classList.remove("is-loading", "is-pausado", "is-ended");
    mostrarStatus("");
  });
  video.addEventListener("waiting", () => {
    if (!video.paused) mostrarStatus("Carregando o vídeo…");
  });
  video.addEventListener("timeupdate", () => {
    if (video.duration && barraVsl) barraVsl.style.transform = `scaleX(${Math.pow(video.currentTime / video.duration, 0.55)})`;
    // Sem som (play automático) não conta como vídeo assistido.
    if (!video.muted && video.duration && video.currentTime / video.duration >= 0.5) etapa("vsl-50");
  });
  video.addEventListener("pause", () => { if (!video.muted && !video.ended) { lembrarVsl(); player.classList.add("is-pausado"); } });
  video.addEventListener("ended", () => {
    if (!video.muted) etapa("vsl-fim");
    player.classList.add("is-ended");
  });
  video.addEventListener("error", () => {
    player.classList.remove("is-loading");
    mostrarStatus("Não foi possível abrir o vídeo. Toque de novo ou siga pela oferta abaixo.");
    playBtn.hidden = false;
    vslStarted = false;
  });
}

let barraVsl = null;
let somBtn = null;
let vslEspera = null;
function lembrarVsl() {
  try { sessionStorage.setItem("vsl_usou", "1"); } catch (e) {}
}

function ligarSom() {
  const video = vslVideo;
  if (!video) return;
  somBtn.remove();
  somBtn = null;
  player.classList.remove("is-mudo", "is-ended");
  lembrarVsl();
  etapa("vsl-play");
  video.muted = false;
  video.currentTime = 0;
  video.play().catch(() => { player.classList.add("is-pausado"); mostrarStatus("Toque no vídeo para assistir com som."); });
  video.focus({ preventScroll: true });
}

function playAutomatico() {
  if (vslStarted || $("#player").hidden) return;
  if (navigator.connection && navigator.connection.saveData) return; // economia de dados ligada
  if (document.hidden) {
    document.addEventListener("visibilitychange", playAutomatico, { once: true });
    return;
  }
  iniciarVsl({ mudo: true });
}

// O navegador só libera som depois de um toque: o primeiro toque na página liga o som (ou dá o play).
let toqueArmado = false;
function armarToque() {
  if (toqueArmado) return;
  toqueArmado = true;
  let x = 0, y = 0;
  const inicio = e => { x = e.changedTouches[0].clientX; y = e.changedTouches[0].clientY; };
  const tentar = e => {
    const t = e.changedTouches && e.changedTouches[0];
    if (t && Math.hypot(t.clientX - x, t.clientY - y) > 10) return; // foi rolagem, não toque
    // botões, links e formulários seguem fazendo o que já fazem
    if (e.target.closest && e.target.closest("a,button,input,label,select,textarea,summary,dialog")) return;
    const r = player.getBoundingClientRect();
    if (r.bottom < 80 || r.top > innerHeight - 80) return;
    removeEventListener("touchstart", inicio);
    removeEventListener("touchend", tentar);
    removeEventListener("click", tentar);
    if (somBtn) ligarSom();
    else if (!vslStarted) iniciarVsl();
  };
  addEventListener("touchstart", inicio, { passive: true });
  addEventListener("touchend", tentar, { passive: true });
  addEventListener("click", tentar);
}

// iPhone em Modo Pouca Energia trava qualquer vídeo automático, mas imagem animada continua rodando.
function mostrarPrevia() {
  const capa = $(".player__capa"), rotulo = $(".player__label");
  if (!VSL_CELULAR || !capa) return;
  capa.parentElement.querySelector("source")?.remove();
  capa.src = "assets/vsl-previa-v7.webp";
  if (rotulo) rotulo.textContent = "Toque para ouvir";
  player.classList.add("is-previa");
}

function comecarSemSom(video) {
  video.muted = video.defaultMuted = true;
  video.setAttribute("muted", "");
  video.autoplay = true;
  player.classList.add("is-mudo");
  somBtn = document.createElement("button");
  somBtn.type = "button";
  somBtn.className = "player__som";
  somBtn.innerHTML = '<i class="player__ring" aria-hidden="true"><svg><use href="#i-play"/></svg></i><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Toque para ouvir</span>';
  somBtn.addEventListener("click", ligarSom);
  player.append(somBtn);
  video.play().catch(() => {
    // o navegador bloqueou o play automático: volta para a capa
    somBtn.remove(); barraVsl.parentElement.remove(); video.remove();
    somBtn = barraVsl = vslVideo = null;
    vslStarted = false;
    player.classList.remove("is-mudo", "is-loading");
    mostrarStatus("");
    playBtn.hidden = false;
    mostrarPrevia();
  });
  armarToque();
}

function alternarVsl() {
  const video = vslVideo;
  if (!video) return;
  if (somBtn) return ligarSom();
  if (video.paused || video.ended) video.play().catch(() => {});
  else video.pause();
}

function iniciarVsl(opcoes) {
  const mudo = !!(opcoes && opcoes.mudo === true);
  if (!VIDEO_SRC || vslStarted) return;
  vslStarted = true;
  clearTimeout(vslEspera);
  if (!mudo) { lembrarVsl(); etapa("vsl-play"); }
  player.classList.add("is-loading");
  mostrarStatus("Carregando o vídeo…");
  playBtn.hidden = true;

  if (/^https?:\/\/.*(youtube|vimeo|panda|vturb|embed)/i.test(VIDEO_SRC)) {
    const frame = document.createElement("iframe");
    frame.src = VIDEO_SRC + (VIDEO_SRC.includes("?") ? "&" : "?") + "autoplay=1";
    frame.allow = "autoplay; fullscreen; picture-in-picture";
    frame.allowFullscreen = true;
    frame.title = "Vídeo de apresentação do kit";
    player.appendChild(frame);
    mostrarStatus("");
    player.classList.remove("is-loading");
    return;
  }

  const video = document.createElement("video");
  video.src = VSL_SRC;
  video.disablePictureInPicture = true;
  video.disableRemotePlayback = true;
  video.tabIndex = 0;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";
  video.muted = mudo;
  video.defaultMuted = mudo;
  if (VSL_CAPA) video.poster = VSL_CAPA;
  video.setAttribute("aria-label", "Vídeo de apresentação do kit");
  // Sem controles nativos: não dá para adiantar. Toque pausa e continua.
  video.addEventListener("click", alternarVsl);
  video.addEventListener("contextmenu", e => e.preventDefault());
  video.addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); alternarVsl(); } });
  const trilho = document.createElement("div");
  trilho.className = "player__barra";
  barraVsl = document.createElement("i");
  trilho.appendChild(barraVsl);
  player.append(video, trilho);
  vslVideo = video;
  ligarVideo(video);

  if (mudo) { // início automático: tenta com som; se o navegador barrar, começa sem som
    if (IOS) { comecarSemSom(video); return; } // o iPhone nunca libera som sem toque
    video.muted = video.defaultMuted = false;
    video.play().then(() => { lembrarVsl(); etapa("vsl-play"); }).catch(() => comecarSemSom(video));
    return;
  }

  const tentativa = video.play();
  if (tentativa && typeof tentativa.then === "function") {
    tentativa.then(() => {
      video.muted = false;
    }).catch(() => {
      player.classList.remove("is-loading");
      player.classList.add("is-fallback");
      player.classList.add("is-pausado");
      mostrarStatus("Toque no vídeo para assistir com som.");
    });
  }
}

if (playBtn) {
  // Começa assim que o script roda; a capa (pré-carregada) segue visível até o primeiro quadro.
  vslEspera = setTimeout(playAutomatico, 0);
  playBtn.addEventListener("click", iniciarVsl);
  playBtn.addEventListener("keydown", e => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      iniciarVsl();
    }
  });
}

const oferta = el("oferta");
function ofertaVisivel() {
  if (!oferta) return false;
  const r = oferta.getBoundingClientRect();
  return r.top < innerHeight * 0.85 && r.bottom > 80;
}
if (oferta && "IntersectionObserver" in window) {
  const obs = new IntersectionObserver(() => {
    if (!ofertaVisivel()) return;
    etapa("oferta-vista");
    obs.disconnect();
  }, { threshold: [0, 0.15, 0.4] });
  obs.observe(oferta);
}
addEventListener("scroll", () => { if (ofertaVisivel()) etapa("oferta-vista"); }, { passive: true });

/* ---------- Barra fixa mobile + entrada ao rolar ---------- */
const sticky = el("sticky");
const hero = $(".hero"), offer = el("oferta");
new IntersectionObserver(() => {
  const hr = hero.getBoundingClientRect(), or = offer.getBoundingClientRect();
  const on = hr.bottom < 0 && or.top > innerHeight * .6;
  sticky.classList.toggle("on", on);
  sticky.setAttribute("aria-hidden", !on);
  $("a", sticky).tabIndex = on ? 0 : -1;
}, { threshold: [0, .1, .5, 1] }).observe(hero);
addEventListener("scroll", () => {
  const hr = hero.getBoundingClientRect(), or = offer.getBoundingClientRect();
  const on = hr.bottom < 0 && or.top > innerHeight * .6;
  sticky.classList.toggle("on", on);
  sticky.setAttribute("aria-hidden", !on);
  $("a", sticky).tabIndex = on ? 0 : -1;
}, { passive: true });

/* ---------- Demonstração "Veja o que tem dentro" ---------- */
$$("[data-demo] .demo__parte").forEach(b => b.addEventListener("click", () => {
  const d = b.closest("[data-demo]");
  $$(".demo__parte", d).forEach(x => x.setAttribute("aria-pressed", x === b));
  $(".demo__ajuda", d).textContent = b.dataset.ajuda;
}));
$$("[data-registro]").forEach(d => {
  const casas = $$("[data-t]", d), hoje = $("[data-hoje]", d), ordem = "IAER";
  casas.forEach((b, i) => {
    const nomear = () => b.setAttribute("aria-label", "Tentativa " + (i + 1) + ": " + { I: "sozinho", A: "com ajuda", E: "erro", R: "recusa" }[b.dataset.t] + ". Toque para trocar.");
    nomear();
    b.addEventListener("click", () => {
      b.dataset.t = b.textContent = ordem[(ordem.indexOf(b.dataset.t) + 1) % 4];
      nomear();
      const p = casas.filter(x => x.dataset.t === "I").length * 10;
      hoje.style.setProperty("--v", p);
      $("b", hoje).textContent = p + "%";
    });
  });
});

/* Se a VSL ainda não estiver atualizada (config.js: vslAtualizada = false), esconde o player e o kicker. */
if (!(F.config || {}).vslAtualizada) { $("#player").hidden = true; $("#vsl-t").hidden = true; }

/* Telas do painel no cartão da oferta */
$$("[data-telas]").forEach(caixa => {
  const img = $(".fone img", caixa), leg = $(".telas__leg", caixa);
  $$("[data-tela]", caixa).forEach(b => b.addEventListener("click", () => {
    $$("[data-tela]", caixa).forEach(x => x.setAttribute("aria-pressed", x === b));
    img.src = `assets/app/${b.dataset.tela}.webp`;
    img.alt = `Tela ${b.textContent} do painel Kit ABA, com caso fictício`;
    leg.textContent = b.dataset.leg;
  }));
});

/* As imagens dos carrosséis só começam a baixar depois do vídeo (ou ao rolar/tocar, ou em 6 s): no 4G elas disputavam a internet com ele. */
(function () {
  const sinais = ["scroll", "touchstart", "pointerdown", "keydown"];
  let feito = false;
  function soltar() {
    if (feito) return;
    feito = true;
    sinais.forEach(s => removeEventListener(s, soltar, true));
    document.querySelectorAll("img[data-src]").forEach(i => { i.src = i.dataset.src; i.removeAttribute("data-src"); });
  }
  sinais.forEach(s => addEventListener(s, soltar, { capture: true, passive: true }));
  player.addEventListener("playing", soltar, true);
  setTimeout(soltar, 6000);
  if (player.hidden || scrollY > 0) soltar();
})();
