/* Funil em quiz (quiz.html): 4 etapas, resultado e oferta. Sem vídeo. */
(function () {
  var F = window.FUNIL;
  var el = function (id) { return document.getElementById(id); };

  // Marca cada etapa uma vez por visita (Vercel Analytics). checkout.js usa a mesma função.
  window.etapa = function (nome) {
    try { if (sessionStorage.getItem("etapa_" + nome)) return; sessionStorage.setItem("etapa_" + nome, "1"); } catch (e) {}
    try { if (window.va) window.va("pageview", { route: "/etapa/" + nome, path: "/etapa/" + nome }); } catch (e) {}
  };

  // Etapas: perfil (junto do gancho), dores (marca quantas quiser), prioridade e volume de casos.
  var Q = [
    { q: "Onde você atua hoje?", o: [
      ["Clínica, consultório ou autônomo(a)", "Em clínica ou por conta própria, o PEI clínico e o relatório para a família já vêm com os campos montados."],
      ["Casa ou escola, como AT ou aplicador(a)", "Para quem aplica: folhas de registro prontas e a carta de apresentação para a escola."],
      ["Escola, sala de aula ou AEE", "Para a escola: PEI educacional com mini guia e relatório de orientação ao professor."],
      ["Estou começando na ABA", "Para começar: mini guias de PEI e um plano de ensino preenchido como exemplo. Não substituem a supervisão."]] },
    { q: "Quais destas acontecem com você?", varias: true, o: [
      ["Perco tempo demais com a parte burocrática", ""],
      ["Cada caso acaba registrado de um jeito", ""],
      ["Sei o que o PEI precisa ter, mas montar demora", ""],
      ["Criei meus modelos e eles nunca ficam no padrão", ""]] },
    { q: "O que você quer resolver primeiro?", o: [
      ["Anamnese e avaliação", ""], ["PEI e plano de ensino", ""],
      ["Plano de conduta, termos e prontuário", ""], ["Registro de sessão e evolução", ""]] },
    { q: "Quantos casos você acompanha hoje?", o: [
      ["Nenhum ainda", "Começar o primeiro caso já com um padrão evita refazer depois."],
      ["De 1 a 3", "Com poucos casos, dá para firmar o padrão antes de a agenda encher."],
      ["De 4 a 10", "Com vários casos, o mesmo padrão evita procurar arquivo por arquivo."],
      ["Mais de 10", "Com a agenda cheia, cada documento que já vem montado pesa na semana."]] }
  ];
  var FOCO = [
    ["Comece pela avaliação", ["Anamnese completa e simplificada", "Entrevista funcional com cuidadores", "Formulário ABC simplificado"]],
    ["Comece pelo PEI", ["PEI clínico ou educacional", "Mini guia de preenchimento", "Plano de ensino preenchido como exemplo"]],
    ["Comece pela parte formal", ["Plano de conduta e intervenção", "Termo de consentimento", "Prontuário do paciente"]],
    ["Comece pelo registro", ["Folhas de registro para 1, 2 e 3 alvos", "Registro digital em Excel", "Relatório para a família"]]
  ];

  var resp = [], passo = 0, travado = false;

  function pergunta() {
    var d = Q[passo];
    el("qzProg").style.width = ((passo + 1) / (Q.length + 1) * 100) + "%";
    el("qzPasso").textContent = "Pergunta " + (passo + 1) + " de " + Q.length;
    el("qzPergunta").textContent = d.q;
    el("capa").hidden = passo > 0;
    el("qzPromessa").hidden = passo > 0;
    el("perguntas").classList.toggle("qz--escolha", passo === 0);
    el("qzOpcoes").innerHTML = "";
    var seguir = null;
    if (d.varias && !resp[passo]) resp[passo] = [];
    d.o.forEach(function (op, i) {
      var b = document.createElement("button");
      var on = d.varias ? resp[passo].indexOf(i) > -1 : resp[passo] === i;
      b.type = "button";
      b.className = "opt" + (on ? " is-on" : "");
      b.textContent = op[0];
      if (d.varias) b.setAttribute("aria-pressed", on);
      b.onclick = function () {
        if (travado) return;
        if (d.varias) {
          var k = resp[passo].indexOf(i);
          if (k > -1) resp[passo].splice(k, 1); else resp[passo].push(i);
          b.classList.toggle("is-on", k === -1);
          b.setAttribute("aria-pressed", k === -1);
          seguir.disabled = !resp[passo].length;
          return;
        }
        travado = true;
        resp[passo] = i;
        b.classList.add("is-on");
        setTimeout(function () { travado = false; avancar(); }, 260);
      };
      el("qzOpcoes").appendChild(b);
    });
    if (d.varias) {
      seguir = document.createElement("button");
      seguir.type = "button";
      seguir.className = "btn qz__seguir";
      seguir.textContent = "Continuar";
      seguir.disabled = !resp[passo].length;
      seguir.onclick = avancar;
      el("qzOpcoes").appendChild(seguir);
    }
    el("qzVoltar").hidden = passo === 0;
  }

  function avancar() {
    window.etapa("quiz-p" + (passo + 1));
    if (passo < Q.length - 1) { passo++; pergunta(); scrollTo(0, 0); } else montar();
  }

  function mostrarPerguntas(sim) {
    ["qzPasso", "qzPergunta", "qzOpcoes"].forEach(function (id) { el(id).hidden = !sim; });
    el("qzMontando").hidden = sim;
  }

  function montar() {
    mostrarPerguntas(false);
    el("qzVoltar").hidden = true;
    el("qzProg").style.width = "100%";
    setTimeout(resultado, 1400);
  }

  function resultado() {
    var f = FOCO[resp[2]];
    el("resPerfilNome").textContent = "Para você: " + Q[0].o[resp[0]][0];
    el("resTitulo").textContent = f[0];
    el("resTexto").textContent = Q[3].o[resp[3]][1] + " A estrutura vem pronta. O que é do caso, só você escreve.";
    el("resPerfil").textContent = Q[0].o[resp[0]][1];
    el("resDores").innerHTML = "";
    resp[1].forEach(function (i) { var li = document.createElement("li"); li.textContent = Q[1].o[i][0]; el("resDores").appendChild(li); });
    el("resDocs").innerHTML = "";
    f[1].forEach(function (t) { var li = document.createElement("li"); li.textContent = t; el("resDocs").appendChild(li); });
    el("perguntas").hidden = true;
    el("resultado").hidden = false;
    scrollTo(0, 0);
    el("resTitulo").focus({ preventScroll: true });
    window.etapa("quiz-resultado");
    var valor = F && F.precos && F.precos.kit;
    if (F && !window.qzViu) { window.qzViu = true; F.evento("ViewContent", { content_ids: ["kit"], content_type: "product", content_name: F.config.produto, value: valor, currency: "BRL" }); }
  }

  el("qzVoltar").onclick = function () { if (passo > 0 && !travado) { passo--; pergunta(); } };
  el("qzRefazer").onclick = function () {
    resp = []; passo = 0;
    el("resultado").hidden = true;
    el("perguntas").hidden = false;
    mostrarPerguntas(true);
    pergunta();
    scrollTo(0, 0);
  };
  document.addEventListener("click", function (e) {
    if (!e.target.closest("a[data-cta]") || !F) return;
    window.etapa("clique-comprar");
    F.evento("CliqueComprar", { content_name: F.config.produto, value: (F.precos || {}).kit, currency: "BRL" }, true);
  }, true);

  pergunta();
  // Quem voltou do app do banco com um Pix em aberto cai direto no resultado, atrás do checkout.
  try { if (localStorage.getItem("kit_pix")) { resp = [0, [2], 1, 1]; resultado(); } } catch (e) {}
})();
