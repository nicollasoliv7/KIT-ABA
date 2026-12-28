/* ===== VÍDEO: edite aqui ===== */
const VIDEO_SRC = "assets/vb-vsl.mp4";
const VIDEO_POSTER = "assets/vb-vsl-capa.jpg";
/* O link de checkout fica em config.js */

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const F = window.FUNIL || { configurado: () => false, evento: () => {}, config: {} };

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

// O checkout.js abre o pagamento; aqui só fica o registro do clique.
$$('a[data-cta]').forEach(a => a.addEventListener("click", () => {
  etapa("vb-clique-comprar");
  F.evento("CliqueComprar", { content_name: "Modelos para VB-MAPP e Portage", value: 37.9, currency: "BRL" }, true);
}));

// E-mail de suporte: as linhas só aparecem quando emailSuporte estiver preenchido em config.js.
if (F.configurado((F.config || {}).emailSuporte)) {
  $("#faqSuporte").hidden = false;
  $("#footSuporte").hidden = false;
}

F.evento("ViewContent", { content_name: "Modelos para VB-MAPP e Portage", value: 37.9, currency: "BRL" });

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
  { q: "Quanto tempo leva para fechar um relatório de avaliação?",
    o: [["Menos de 2 horas", 1], ["De 2 a 4 horas", 3], ["De 4 a 8 horas", 6], ["Mais de um dia de trabalho", 9]] },
  { q: "Qual instrumento você usa mais?",
    o: [["VB-MAPP", 0], ["Portage", 1], ["Os dois", 2], ["Estou começando a usar", 3]] },
  { q: "Em qual etapa você mais trava?",
    o: [["Organizar os resultados", 0], ["Escrever o relatório", 1], ["Transformar em metas do PEI", 2], ["Explicar à família e acompanhar", 3]] },
  { q: "Quantas avaliações ou reavaliações você faz por mês?",
    o: [["1 ou 2", 1], ["3 a 5", 2], ["6 ou mais", 3], ["Supervisiono as da equipe", 4]] }
];
const FOCUS = [
  { tag: "Resultados", title: "Comece pelos resultados",
    text: "Com os totais em uma folha-resumo e o caso em uma síntese, o relatório deixa de depender de várias anotações soltas.",
    mod: "etapa Resultados", tab: 0 },
  { tag: "Relatório", title: "Comece pelo relatório",
    text: "Os dois modelos já vêm em nove partes, da identificação aos limites do documento. Você escreve sobre a criança.",
    mod: "etapa Relatório", tab: 1 },
  { tag: "PEI", title: "Comece pela ponte até o PEI",
    text: "Cada linha pede a dificuldade, a meta, a estratégia e o critério. Os dez exemplos mostram como escrever de forma observável.",
    mod: "etapa PEI", tab: 2 },
  { tag: "Família", title: "Comece pela devolutiva",
    text: "O roteiro organiza a conversa com a família e o gráfico mostra a evolução nas reavaliações.",
    mod: "etapa Família e evolução", tab: 3 }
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
    ? "Seu relatório já sai rápido. Os modelos ajudam a manter o mesmo formato quando as avaliações aumentarem."
    : `Você marcou ${Q[0].o[ans[0]][0].toLowerCase()} por relatório. Os modelos poupam a montagem do documento; a análise continua sendo sua.`;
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
    if (video.duration && video.currentTime / video.duration >= 0.5) etapa("vb-vsl-50");
  });
  video.addEventListener("ended", () => {
    etapa("vb-vsl-fim");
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
  etapa("vb-vsl-play");
  player.classList.add("is-loading");
  mostrarStatus("Carregando o vídeo…");
  playBtn.hidden = true;

  if (/^https?:\/\/.*(youtube|vimeo|panda|vturb|embed)/i.test(VIDEO_SRC)) {
    const frame = document.createElement("iframe");
    frame.src = VIDEO_SRC + (VIDEO_SRC.includes("?") ? "&" : "?") + "autoplay=1";
    frame.allow = "autoplay; fullscreen; picture-in-picture";
    frame.allowFullscreen = true;
    frame.title = "Vídeo de apresentação dos modelos";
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
  video.setAttribute("aria-label", "Vídeo de apresentação dos modelos");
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
    etapa("vb-oferta-vista");
    obs.disconnect();
  }, { threshold: [0, 0.15, 0.4] });
  obs.observe(oferta);
}
addEventListener("scroll", () => { if (ofertaVisivel()) etapa("vb-oferta-vista"); }, { passive: true });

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
