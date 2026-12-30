/* =====================================================================
   NOTIFICAÇÕES DE VENDAS (toast inferior esquerdo) — index.html
   Incluído no fim do <body> como <script src="prova.js" defer></script>.
   - Nomes fictícios (30) e somente CAPITAIS brasileiras reais (27).
   - Primeiro balão depois de 30 s. Depois o ritmo é irregular: a próxima espera é longa,
     a seguinte é curta e as demais são sorteadas (para não parecer programado).
   - Fica 5,2–6,2 s na tela e some com fade. Cada balão alterna levemente a posição.
   - O "x" fecha e não mostra mais nesta sessão (sessionStorage).
   - Sobe quando a barra fixa mobile (.sticky.on) está visível, para não cobrir o CTA.
   - Pausa quando a aba está em segundo plano ou há um <dialog> aberto.
   ===================================================================== */
(function () {
  "use strict";
  var box = document.getElementById("vendas");
  if (!box) return;

  /* ---------- Dados (edite à vontade: todos fictícios) ---------- */
  var NOMES = [
    "Bruna", "Camila", "Fernanda", "Juliana", "Patrícia", "Renata", "Larissa", "Aline",
    "Beatriz", "Tatiane", "Mariana", "Carolina", "Luciana", "Priscila", "Vanessa", "Débora",
    "Rafael", "Thiago", "Bruno", "Rodrigo", "Marcelo", "Felipe", "Gustavo", "Eduardo",
    "Leonardo", "Daniel", "André", "Lucas", "Diego", "Vinícius"
  ];
  // Apenas capitais de estado (nenhuma cidade que não seja capital, ex.: Guarulhos).
  // 3º item = peso no sorteio: as 12 mais habitadas aparecem 3x mais que as demais.
  var CAPITAIS = [
    ["São Paulo", "SP", 3], ["Rio de Janeiro", "RJ", 3], ["Brasília", "DF", 3], ["Salvador", "BA", 3],
    ["Fortaleza", "CE", 3], ["Belo Horizonte", "MG", 3], ["Manaus", "AM", 3], ["Curitiba", "PR", 3],
    ["Recife", "PE", 3], ["Porto Alegre", "RS", 3], ["Belém", "PA", 3], ["Goiânia", "GO", 3],
    ["São Luís", "MA", 1], ["Maceió", "AL", 1], ["Campo Grande", "MS", 1], ["Natal", "RN", 1],
    ["Teresina", "PI", 1], ["João Pessoa", "PB", 1], ["Florianópolis", "SC", 1], ["Cuiabá", "MT", 1],
    ["Aracaju", "SE", 1], ["Vitória", "ES", 1], ["Porto Velho", "RO", 1], ["Macapá", "AP", 1],
    ["Rio Branco", "AC", 1], ["Boa Vista", "RR", 1], ["Palmas", "TO", 1]
  ];
  var CIDADES = []; // lista ponderada usada no sorteio
  CAPITAIS.forEach(function (c) { for (var i = 0; i < c[2]; i++) CIDADES.push([c[0], c[1]]); });
  var TEMPOS = [
    "agora mesmo", "há 2 minutos", "há 5 minutos", "há 7 minutos", "há 12 minutos",
    "há 18 minutos", "há 26 minutos", "há 35 minutos", "há 44 minutos"
  ];

  var CHAVE = "vendas_toast_fechado"; // sessionStorage: vale só enquanto a aba/sessão existir
  var VISIVEL = [5200, 6200];         // tempo na tela (5,2–6,2 s), variando um pouco
  var PRIMEIRO = 30000;               // primeira aparição: 30 s depois de entrar na página
  // Ritmo irregular para não parecer programado:
  // depois do 1º balão a pausa é longa; depois do 2º, curta; do 3º em diante, sortida.
  var PAUSA_LONGA = [24000, 40000];   // ms (24–40 s)
  var PAUSA_CURTA = [8000, 15000];    // ms (8–15 s)
  var PAUSA_MEDIA = [15000, 24000];   // ms (15–24 s)
  var sacoPausas = [];
  var mostrados = 0, pausas = 0, inicio = Date.now();

  function sortearPausa(faixa) { return faixa[0] + Math.random() * (faixa[1] - faixa[0]); }
  function proximaEspera() {
    pausas++;
    if (pausas === 1) return sortearPausa(PAUSA_LONGA); // o próximo demora mais
    if (pausas === 2) return sortearPausa(PAUSA_CURTA); // depois vem mais rápido
    if (!sacoPausas.length) sacoPausas = misturar(["C", "L", "M", "C", "L", "C", "M"]);
    var tipo = sacoPausas.pop();
    return sortearPausa(tipo === "C" ? PAUSA_CURTA : tipo === "L" ? PAUSA_LONGA : PAUSA_MEDIA);
  }

  function fechado() {
    try { return sessionStorage.getItem(CHAVE) === "1"; } catch (e) { return false; }
  }
  if (fechado()) return; // já fechado pelo usuário nesta sessão: nem agenda

  /* ---------- Sorteio sem repetição imediata (saco embaralhado) ---------- */
  function misturar(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  var sacos = {};
  function sortear(chave, fonte) {
    var s = sacos[chave];
    if (!s || !s.length) {
      s = sacos[chave] = misturar(fonte.slice());
      // evita repetir o último item sorteado logo na primeira posição do novo saco
      var ultimo = sacos[chave + "_ultimo"];
      if (s.length > 1 && s[s.length - 1] === ultimo) {
        var t = s[0]; s[0] = s[1]; s[1] = t;
      }
    }
    var item = s.pop();
    sacos[chave + "_ultimo"] = item;
    return item;
  }

  /* ---------- Montagem do toast ---------- */
  var atual = null, tMostrar = 0, tSumir = 0;

  function criar() {
    var nome = sortear("nome", NOMES);
    var cap = sortear("cap", CIDADES);
    var tempo = sortear("tempo", TEMPOS);

    var el = document.createElement("div");
    el.className = "venda" + (Math.random() < .5 ? " venda--alt" : "");

    var ico = document.createElement("span");
    ico.className = "venda__ico";
    ico.setAttribute("aria-hidden", "true");
    ico.innerHTML = '<svg><use href="#i-check"/></svg>';

    // Texto montado com textContent (dados são constantes internas, mas fica seguro de editar)
    var txt = document.createElement("p");
    txt.className = "venda__txt";
    var forte = document.createElement("strong");
    forte.textContent = nome;
    txt.appendChild(forte);
    txt.appendChild(document.createTextNode(" comprou " + tempo + " "));
    var cid = document.createElement("span");
    cid.className = "venda__cid";
    cid.textContent = "— " + cap[0] + "/" + cap[1];
    txt.appendChild(cid);

    var x = document.createElement("button");
    x.type = "button";
    x.className = "venda__x";
    x.setAttribute("aria-label", "Fechar notificação de vendas");
    x.textContent = "×";
    x.addEventListener("click", fecharSessao);

    el.appendChild(ico);
    el.appendChild(txt);
    el.appendChild(x);
    return el;
  }

  function mostrar() {
    if (fechado() || atual) return;
    var el = criar();
    box.appendChild(el);
    atual = el;
    mostrados++;
    // Dois frames para a transição de entrada rodar de forma confiável também no mobile
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { el.classList.add("on"); });
    });
    tSumir = setTimeout(sumir, sortearPausa(VISIVEL));
  }

  function remover(el) {
    if (!el) return;
    el.classList.remove("on");
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 420);
  }

  function sumir() {
    if (!atual) return;
    remover(atual);
    atual = null;
    agendar(proximaEspera());
  }

  function agendar(ms) {
    clearTimeout(tMostrar);
    if (fechado()) return;
    tMostrar = setTimeout(function ciclo() {
      if (fechado()) return;
      // Não aparece com modal aberto (checkout, pop-up de saída) nem com a aba escondida
      if (document.hidden || document.querySelector("dialog[open]")) {
        tMostrar = setTimeout(ciclo, 2500);
        return;
      }
      mostrar();
    }, ms);
  }

  function fecharSessao() {
    try { sessionStorage.setItem(CHAVE, "1"); } catch (e) {}
    clearTimeout(tMostrar);
    clearTimeout(tSumir);
    if (atual) { remover(atual); atual = null; }
  }

  // Pausa quando a aba fica escondida (economiza CPU/bateria) e retoma ao voltar
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      clearTimeout(tMostrar);
      clearTimeout(tSumir);
      if (atual) {
        var el = atual;
        atual = null;
        el.classList.remove("on");
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    } else if (!fechado() && !atual) {
      // Se ainda não apareceu nenhum balão, respeita os 30 s desde a entrada na página
      var espera = mostrados === 0 ? Math.max(1500, PRIMEIRO - (Date.now() - inicio)) : 2500;
      agendar(espera);
    }
  });

  // Sobe o toast quando a barra fixa mobile aparece, para não cobrir o CTA
  var sticky = document.getElementById("sticky");
  if (sticky && "MutationObserver" in window) {
    var sync = function () { box.classList.toggle("sobe", sticky.classList.contains("on")); };
    new MutationObserver(sync).observe(sticky, { attributes: true, attributeFilter: ["class"] });
    sync();
  }

  agendar(PRIMEIRO);
})();
