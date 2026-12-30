/* ===== VÍDEO: edite aqui ===== */
const VIDEO_SRC = "assets/vsl-v7-20261229.mp4";   // ex.: "assets/vsl-20261224.mp4" ou "https://www.youtube.com/embed/ID"
const VIDEO_POSTER = "assets/vsl-capa-v7.jpg"; // ex.: "assets/vsl-capa.jpg"
// No celular entra a versão em pé (4:5), com o mesmo áudio.
const VSL_CELULAR = window.matchMedia("(max-width: 47.99rem)").matches;
const VSL_SRC = VSL_CELULAR ? "assets/vsl-v7-20261229-4x5.mp4" : VIDEO_SRC;
const VSL_CAPA = VSL_CELULAR ? "assets/vsl-capa-v7-4x5.jpg" : VIDEO_POSTER;
const VSL_ESPERA_MS = 1500;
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

/* ---------- Vitrine "Veja o que tem dentro" ---------- */
function openTab(i) {
  $$("[data-parte]").forEach(d => d.open = +d.dataset.parte === i);
}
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
      const apoio = img.src.includes("apoio-");          // essas artes têm a faixa VB-MAPP/Portage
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
    if (video.duration && barraVsl) barraVsl.style.transform = `scaleX(${video.currentTime / video.duration})`;
    // Sem som (play automático) não conta como vídeo assistido.
    if (!video.muted && video.duration && video.currentTime / video.duration >= 0.5) etapa("vsl-50");
  });
  video.addEventListener("pause", () => { if (!video.muted && !video.ended) lembrarVsl(); });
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

/* Quem já deu play ou pausou nesta visita não recebe play automático de novo. */
let barraVsl = null;
let somBtn = null;
let vslEspera = null;
function lembrarVsl() {
  try { sessionStorage.setItem("vsl_usou", "1"); } catch (e) {}
}
function jaUsouVsl() {
  try { return sessionStorage.getItem("vsl_usou") === "1"; } catch (e) { return false; }
}

function ligarSom() {
  const video = vslVideo;
  if (!video) return;
  somBtn.remove();
  somBtn = null;
  barraVsl.parentElement.remove();
  barraVsl = null;
  player.classList.remove("is-mudo", "is-ended");
  lembrarVsl();
  etapa("vsl-play");
  video.muted = false;
  video.currentTime = 0;
  video.controls = true;
  video.play().catch(() => mostrarStatus("Toque em play no vídeo para assistir com som."));
  video.focus({ preventScroll: true });
}

function playAutomatico() {
  if (vslStarted || jaUsouVsl() || $("#player").hidden) return;
  if (navigator.connection && navigator.connection.saveData) return; // economia de dados ligada
  if (document.hidden) {
    document.addEventListener("visibilitychange", playAutomatico, { once: true });
    return;
  }
  iniciarVsl({ mudo: true });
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
  video.controls = !mudo;
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";
  video.muted = mudo;
  video.defaultMuted = mudo;
  if (VSL_CAPA) video.poster = VSL_CAPA;
  video.setAttribute("aria-label", "Vídeo de apresentação do kit");
  player.appendChild(video);
  vslVideo = video;
  ligarVideo(video);

  if (mudo) {
    player.classList.add("is-mudo");
    somBtn = document.createElement("button");
    somBtn.type = "button";
    somBtn.className = "player__som";
    somBtn.innerHTML = '<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>Toque para ouvir</span>';
    somBtn.addEventListener("click", ligarSom);
    const trilho = document.createElement("div");
    trilho.className = "player__barra";
    barraVsl = document.createElement("i");
    trilho.appendChild(barraVsl);
    player.append(somBtn, trilho);
    video.play().catch(() => {
      // o navegador bloqueou o play automático: volta para a capa
      somBtn.remove(); trilho.remove(); video.remove();
      somBtn = barraVsl = vslVideo = null;
      vslStarted = false;
      player.classList.remove("is-mudo", "is-loading");
      mostrarStatus("");
      playBtn.hidden = false;
    });
    return;
  }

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
  const agendar = () => { vslEspera = setTimeout(playAutomatico, VSL_ESPERA_MS); };
  if (document.readyState === "complete") agendar(); else window.addEventListener("load", agendar, { once: true });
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
