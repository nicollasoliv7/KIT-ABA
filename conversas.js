/* =====================================================================
   PROVA SOCIAL ESTILO WHATSAPP — conversas ilustrativas com prints do painel
   ---------------------------------------------------------------------
   Monta a lista dentro de cada <section class="wa" data-wa="...">
   usando o bloco <ul class="wa__lista" data-wa-lista></ul>.
   - base:     página com VSL (/), página estática (kit.html) e quiz.html
   - downsell: downsell.html e kit-27.html (R$ 27)
   - volta:    oferta.html e kit-19.html (R$ 19)
   As fotos são telas reais do painel (assets/app/*.webp) com um caso fictício.
   Nenhum link de navegação do funil é alterado por este arquivo: cada
   estrutura segue com as suas próprias páginas de saída.
   ===================================================================== */
(function () {
  "use strict";
  var FOTOS = {
    pei: ["assets/app/pei.webp", "Print do PEI clínico aberto no painel do Kit ABA, com um caso fictício"],
    evolucao: ["assets/app/evolucao.webp", "Print do gráfico de evolução no painel do Kit ABA, com um caso fictício"],
    materiais: ["assets/app/materiais.webp", "Print da lista de documentos no painel do Kit ABA, com um caso fictício"],
    sessao: ["assets/app/sessao.webp", "Print do registro de sessão no painel do Kit ABA, com um caso fictício"],
    hoje: ["assets/app/hoje.webp", "Print da tela Hoje do painel do Kit ABA, com um caso fictício"]
  };

  function foto(chave, texto, hora) {
    var f = FOTOS[chave];
    return { tipo: "foto", src: f[0], alt: f[1], texto: texto, hora: hora };
  }
  function ent(texto, hora) { return { tipo: "in", texto: texto, hora: hora }; }
  function sai(texto, hora) { return { tipo: "out", texto: texto, hora: hora }; }

  var CONVERSAS = {
    base: [
      {
        iniciais: "CR", nome: "Camila Rocha", cargo: "Terapeuta ABA", quando: "há 2 h", dia: "Hoje",
        mensagens: [
          ent("Oi! Achei que não ia dar tempo de montar o PEI antes da supervisão de amanhã…", "09:12"),
          ent("Mas abri o PEI clínico com o mini guia e já estou preenchendo. Me salvou 🙌", "09:13"),
          foto("pei", "Olha o PEI aqui no painel: já preenchi o que a criança quer e o que ela quer parar.", "09:14"),
          sai("Que bom, Camila! Qualquer dúvida me chama.", "09:15"),
          ent("Obrigada! Já mandei o link pra minha equipe.", "09:16")
        ]
      },
      {
        iniciais: "RM", nome: "Rodrigo Martins", cargo: "Psicólogo", quando: "há 5 h", dia: "Hoje",
        mensagens: [
          ent("Fechei o kit ontem e peguei junto o adicional das Planilhas de Gráficos e Acompanhamento.", "14:02"),
          ent("Joguei os dados da sessão e o gráfico saiu pronto. Não preciso mais montar do zero.", "14:03"),
          foto("evolucao", "Esse é o gráfico de evolução que saiu:", "14:04"),
          sai("Boa, Rodrigo! O registro e o acompanhamento ficam no mesmo lugar.", "14:06"),
          ent("Valeu cada centavo. Já usei com dois pacientes.", "14:07")
        ]
      },
      {
        iniciais: "JP", nome: "Juliana Prado", cargo: "Analista do Comportamento", quando: "há 1 dia", dia: "Ontem",
        mensagens: [
          ent("Tô de férias e quase deixei pra comprar quando voltasse kkk", "08:40"),
          ent("Ainda bem que não. Abri o painel pelo celular e já usei o plano de ensino hoje.", "08:41"),
          foto("materiais", "Achei o plano de ensino na busca do painel:", "08:42"),
          sai("Aproveita as férias e volta com tudo pronto 😄", "08:44"),
          ent("Por R$ 37 achei que viria pouca coisa. São 43 documentos e 7 bônus, né? É bem mais do que eu esperava kkk", "08:45")
        ]
      },
      {
        iniciais: "FL", nome: "Fernanda Lima", cargo: "Supervisora ABA", quando: "há 1 dia", dia: "Ontem",
        mensagens: [
          ent("Fernanda aqui, da clínica. Peguei o kit com o adicional de Textos prontos pra família e escola e o de Organização da rotina.", "19:20"),
          ent("Mandei o combinado sobre faltas e atrasos pra uma mãe e ela entendeu de primeira.", "19:21"),
          foto("sessao", "Registrei a sessão de hoje pelo celular, olha:", "19:23"),
          sai("Que ótimo! A agenda semanal e o checklist de materiais também ajudam na rotina.", "19:24"),
          ent("Já imprimi os dois. E o painel abriu certinho no celular, obrigada!", "19:25")
        ]
      }
    ],
    downsell: [
      {
        iniciais: "PN", nome: "Patrícia Nunes", cargo: "Terapeuta ABA", quando: "há 3 h", dia: "Hoje",
        mensagens: [
          ent("Tinha fechado a página e chegou a condição de R$ 27. Valeu a pena esperar kkk", "10:02"),
          ent("É o kit completo, com os 43 documentos e os 7 bônus.", "10:03"),
          foto("sessao", "Já registrei a primeira sessão no painel:", "10:04"),
          sai("Aproveita! Depois que sai, a condição de R$ 27 não volta.", "10:06"),
          ent("Já indiquei pra minha dupla.", "10:07")
        ]
      },
      {
        iniciais: "RA", nome: "Renata Alves", cargo: "Aplicadora ABA", quando: "há 1 dia", dia: "Ontem",
        mensagens: [
          ent("Achei que R$ 27 fosse vir só uma parte. Abri hoje e está tudo lá.", "16:20"),
          foto("materiais", "Olha a lista de documentos no painel:", "16:22"),
          sai("É o mesmo kit completo. Bom proveito!", "16:24"),
          ent("Já baixei as folhas de registro para a sessão de amanhã.", "16:25")
        ]
      }
    ],
    volta: [
      {
        iniciais: "AS", nome: "Aline Souza", cargo: "Psicóloga", quando: "há 4 h", dia: "Hoje",
        mensagens: [
          ent("Fui deixando e chegou a última condição de R$ 19. Fechei na hora.", "11:10"),
          ent("Mesmos 43 documentos, 7 bônus e o painel.", "11:11"),
          foto("pei", "Olha o PEI aberto aqui no painel:", "11:12"),
          sai("Boa! É a última condição desta visita.", "11:13"),
          ent("Já abri o PEI no celular, obrigada!", "11:14")
        ]
      },
      {
        iniciais: "TC", nome: "Tatiane Costa", cargo: "Terapeuta ABA", quando: "há 1 dia", dia: "Ontem",
        mensagens: [
          ent("Peguei por R$ 19 achando que era pouco. Tem 43 documentos e 7 bônus.", "20:05"),
          foto("evolucao", "E o gráfico de evolução já funciona:", "20:07"),
          sai("É o kit completo. Bons atendimentos!", "20:08"),
          ent("Já usei com dois casos hoje.", "20:09")
        ]
      }
    ]
  };

  function esc(t) {
    return String(t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function msgHTML(m) {
    if (m.tipo === "foto") {
      return '<div class="wa__msg wa__msg--in wa__msg--foto">' +
        '<button type="button" class="wa__midia" aria-label="Ampliar print do painel">' +
        '<img src="' + m.src + '" width="600" height="1200" alt="' + esc(m.alt) + '" loading="lazy" decoding="async"></button>' +
        '<p>' + esc(m.texto) + '</p><span>' + esc(m.hora) + '</span></div>';
    }
    var out = m.tipo === "out";
    return '<div class="wa__msg ' + (out ? "wa__msg--out" : "wa__msg--in") + '">' +
      '<p>' + esc(m.texto) + '</p><span>' + esc(m.hora) + (out ? " <i>✓✓</i>" : "") + '</span></div>';
  }

  function cardHTML(c) {
    return '<li class="wa__item"><article class="wa__card">' +
      '<header class="wa__top"><span class="wa__av" aria-hidden="true">' + esc(c.iniciais) + '</span>' +
      '<div class="wa__who"><strong>' + esc(c.nome) + '</strong><span>' + esc(c.cargo) + ' · ' + esc(c.quando) + '</span></div></header>' +
      '<div class="wa__chat" role="group" aria-label="Conversa ilustrativa com ' + esc(c.nome) + '">' +
      '<p class="wa__dia">' + esc(c.dia) + '</p>' + c.mensagens.map(msgHTML).join("") +
      '</div></article></li>';
  }

  var secoes = document.querySelectorAll("[data-wa]");
  if (!secoes.length) return;
  var alguma = false;
  secoes.forEach(function (sec) {
    var chave = sec.getAttribute("data-wa") || "base";
    var lista = sec.querySelector("[data-wa-lista]");
    var dados = CONVERSAS[chave];
    if (!lista || !dados) return;
    lista.innerHTML = dados.map(cardHTML).join("");
    alguma = true;
  });
  if (!alguma) return;

  /* Ampliar o print ao toque (mesmo visual do zoom dos carrosséis) */
  var caixa = document.createElement("dialog");
  caixa.className = "zoom";
  caixa.id = "zoomWa";
  caixa.setAttribute("aria-label", "Print ampliado");
  caixa.innerHTML = '<button type="button" class="zoom__fechar" aria-label="Fechar">&#215;</button><img alt="">';
  document.body.appendChild(caixa);
  var grande = caixa.querySelector("img");
  caixa.querySelector(".zoom__fechar").addEventListener("click", function () { caixa.close(); });
  caixa.addEventListener("click", function (e) { if (e.target.tagName !== "IMG") caixa.close(); });
  document.addEventListener("click", function (e) {
    var botao = e.target.closest && e.target.closest(".wa__midia");
    if (!botao) return;
    var img = botao.querySelector("img");
    if (!img) return;
    grande.src = img.currentSrc || img.src;
    grande.alt = img.alt;
    if (typeof caixa.showModal === "function") caixa.showModal();
  });
})();
