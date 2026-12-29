/* ===== VÍDEO: edite aqui ===== */
const VIDEO_SRC = "assets/vsl-20261224.mp4";   // ex.: "assets/vsl-20261224.mp4" ou "https://www.youtube.com/embed/ID"
const VIDEO_POSTER = "assets/vsl-capa.jpg"; // ex.: "assets/vsl-capa.jpg"
/* O link de checkout fica em config.js */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

// Checkout: links "#" marcados com data-cta apontam para a compra.
// O link vem de checkout.kit (config.js).
const F = window.FUNIL || { configurado: () => false, evento: () => {}, urlCheckoutKit: () => "", config: {} };
const URL_KIT = F.urlCheckoutKit(); // bumps: oferecidos dentro do checkout da Perfect Pay
const temCheckout = !!URL_KIT;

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
  if (temCheckout) { a.href = URL_KIT; a.rel = "noopener"; }
  // Clique em comprar: evento personalizado. O InitiateCheckout é enviado pelo checkout da Perfect Pay com o mesmo pixel;
  // a página não envia InitiateCheckout para não contar duas vezes.
  a.addEventListener("click", () => {
    etapa("clique-comprar");
    if (temCheckout) F.evento("CliqueComprar", { content_name: F.config.produto, value: (F.precos || {}).kit, currency: "BRL" }, true);
  });
});

// E-mail de suporte: as linhas só aparecem quando emailSuporte estiver preenchido em config.js.
if (F.configurado((F.config || {}).emailSuporte)) {
  $("#faqSuporte").hidden = false;
  $("#footSuporte").hidden = false;
}

const PRECO_KIT = (F.precos || {}).kit || 37;

F.evento("ViewContent", { content_name: (F.config || {}).produto, value: PRECO_KIT, currency: "BRL" });

/* ---------- Abas do kit ---------- */
const tabs = $$('[role=tab]');
function openTab(i, focus) {
  tabs.forEach((t, n) => {
    const on = n === i;
    t.setAttribute("aria-selected", on);
    t.tabIndex = on ? 0 : -1;
    const p = $("#" + t.getAttribute("aria-controls"));
    p.hidden = !on;
    if (on) { p.classList.remove("flash"); void p.offsetWidth; p.classList.add("flash"); }
  });
  if (focus) tabs[i].focus();
}
tabs.forEach((t, i) => {
  t.addEventListener("click", () => openTab(i));
  t.addEventListener("keydown", e => {
    const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (k) { e.preventDefault(); openTab((i + k + tabs.length) % tabs.length, true); }
  });
});

/* ---------- Quiz ---------- */
const Q = [
  { q: "Quanto tempo por semana vai para montar ou ajustar documentos?",
    o: [["Menos de 1 hora", 1], ["De 1 a 3 horas", 2], ["De 3 a 6 horas", 4.5], ["Mais de 6 horas", 8]] },
  { q: "Como estão os seus registros hoje?",
    o: [["Padronizados em todos os casos", 0], ["Cada caso de um jeito", 1], ["Entre planilhas, caderno e arquivos soltos", 2], ["Quase tudo no improviso", 3]] },
  { q: "Em qual etapa você mais trava?",
    o: [["Avaliação funcional e preferências", 0], ["PEI e plano de ensino", 1], ["Plano de conduta, termos e prontuário", 2], ["Coleta de dados e evolução", 3]] },
  { q: "Quantos casos você atende ou supervisiona?",
    o: [["1 a 3", 1], ["4 a 10", 2], ["Mais de 10", 3], ["Cuido de uma clínica ou equipe", 4]] }
];
const FOCUS = [
  { tag: "Avaliação", title: "Seu atrito está na avaliação",
    text: "Entender a função do comportamento toma tempo quando cada entrevista e cada ABC nasce de uma folha em branco. Com os formulários prontos, você chega ao PEI já com os dados organizados.",
    mod: "parte Avaliação", tab: 0 },
  { tag: "Planejamento", title: "Você trava na hora de escrever o plano",
    text: "Você sabe o que ensinar, mas redigir PEI e plano de ensino do zero come a semana. Os modelos, os guias e um exemplo preenchido mostram o formato e deixam o caso para você escrever.",
    mod: "parte Planejamento e ensino", tab: 1 },
  { tag: "Parte formal", title: "Falta um padrão para a parte formal",
    text: "Termo de consentimento, prontuário e plano de conduta pedem cuidado, e ninguém quer inventar isso sozinho. Os modelos dão o ponto de partida para você adaptar e levar à revisão jurídica.",
    mod: "parte Intervenção e manejo", tab: 2 },
  { tag: "Dados", title: "Seus dados estão espalhados",
    text: "Quando o registro vive entre caderno, planilha e arquivo solto, fica difícil ver a evolução do aprendiz. Folhas padronizadas e duas planilhas em Excel ajudam a juntar tudo no mesmo formato.",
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
  const hours = Q[0].o[ans[0]][1];
  const f = FOCUS[Q[2].o[ans[2]][1]];
  el("resTag").textContent = f.tag;
  el("resTitle").textContent = f.title;
  el("resText").textContent = f.text;
  el("resTime").textContent = hours <= 1
    ? "Você já gasta pouco tempo com papelada. O kit serve mais para manter o mesmo padrão em todos os casos quando a agenda crescer."
    : `Você marcou ${Q[0].o[ans[0]][0].toLowerCase()} por semana com documentos. O kit tira o trabalho de montar o modelo; preencher e raciocinar sobre o caso continuam com você.`;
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
    player.classList.remove("is-loading");
    mostrarStatus("");
  });
  video.addEventListener("waiting", () => {
    if (!video.paused) mostrarStatus("Carregando o vídeo…");
  });
  video.addEventListener("timeupdate", () => {
    if (video.duration && video.currentTime / video.duration >= 0.5) etapa("vsl-50");
  });
  video.addEventListener("ended", () => {
    etapa("vsl-fim");
    player.classList.add("is-ended");
  });
  video.addEventListener("error", () => {
    player.classList.remove("is-loading");
    mostrarStatus("Não foi possível abrir o vídeo. Toque de novo ou siga pela oferta abaixo.");
    playBtn.hidden = false;
    vslStarted = false;
  });
}

function iniciarVsl() {
  if (!VIDEO_SRC || vslStarted) return;
  vslStarted = true;
  etapa("vsl-play");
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
  video.src = VIDEO_SRC;
  video.controls = true;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";
  video.muted = false;
  video.defaultMuted = false;
  if (VIDEO_POSTER) video.poster = VIDEO_POSTER;
  video.setAttribute("aria-label", "Vídeo de apresentação do kit");
  player.appendChild(video);
  vslVideo = video;
  ligarVideo(video);

  const tentativa = video.play();
  if (tentativa && typeof tentativa.then === "function") {
    tentativa.then(() => {
      video.muted = false;
    }).catch(() => {
      player.classList.remove("is-loading");
      player.classList.add("is-fallback");
      mostrarStatus("Toque em play no vídeo para assistir com som.");
      video.controls = true;
    });
  }
}

if (playBtn) {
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

/* O vídeo atual fala em R$ 17 e "mais de 30 modelos": fica escondido até a nova VSL (config.js). */
if (!(F.config || {}).vslAtualizada) { $("#player").hidden = true; $("#vsl-t").hidden = true; }
