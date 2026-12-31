/* Funil em quiz (quiz.html): 4 perguntas, resultado e oferta. Sem vídeo. */
(function () {
  var F = window.FUNIL;
  var el = function (id) { return document.getElementById(id); };

  // Marca cada etapa uma vez por visita (Vercel Analytics). checkout.js usa a mesma função.
  window.etapa = function (nome) {
    try { if (sessionStorage.getItem("etapa_" + nome)) return; sessionStorage.setItem("etapa_" + nome, "1"); } catch (e) {}
    try { if (window.va) window.va("pageview", { route: "/etapa/" + nome, path: "/etapa/" + nome }); } catch (e) {}
  };

  var Q = [
    { q: "Qual destas é você?", o: [
      ["Terapeuta ou psicóloga(o)", "Na clínica, o PEI clínico e o relatório para a família já vêm com os campos montados."],
      ["AT ou aplicador(a)", "Para quem aplica: folhas de registro prontas e a carta de apresentação para a escola."],
      ["Trabalho na escola ou no AEE", "Para a escola: PEI educacional com mini guia e relatório de orientação ao professor."],
      ["Estou começando na ABA", "Para começar: mini guias de PEI e um plano de ensino preenchido como exemplo. Não substituem a supervisão."]] },
    { q: "Chega um caso novo. Como começa a sua documentação?", o: [
      ["Monto tudo do zero", "Montar do zero toma tempo antes mesmo de o atendimento começar."],
      ["Procuro um modelo na internet ou em grupo", "Modelo solto da internet raramente conversa com o resto do caso."],
      ["Reaproveito o arquivo de outro caso", "Reaproveitar arquivo antigo pede apagar e conferir tudo de novo."],
      ["Já tenho um padrão, mas quero melhorar", "Você já tem um caminho. Os modelos completam o que falta."]] },
    { q: "O que mais pesa hoje?", o: [
      ["Anamnese e avaliação", ""], ["Escrever o PEI e o plano de ensino", ""],
      ["Plano de conduta, termos e prontuário", ""], ["Registrar a sessão e ver a evolução", ""]] },
    { q: "Quanto da sua semana vai em papelada?", o: [
      ["Menos de 1 hora", ""], ["De 1 a 3 horas", ""], ["De 3 a 6 horas", ""], ["Mais de 6 horas", ""]] }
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
    el("qzOpcoes").innerHTML = "";
    d.o.forEach(function (op, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "opt" + (resp[passo] === i ? " is-on" : "");
      b.textContent = op[0];
      b.onclick = function () {
        if (travado) return;
        travado = true;
        resp[passo] = i;
        b.classList.add("is-on");
        window.etapa("quiz-p" + (passo + 1));
        setTimeout(function () {
          travado = false;
          if (passo < Q.length - 1) { passo++; pergunta(); scrollTo(0, 0); } else montar();
        }, 260);
      };
      el("qzOpcoes").appendChild(b);
    });
    el("qzVoltar").hidden = passo === 0;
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
    el("resTitulo").textContent = f[0];
    el("resTexto").textContent = Q[1].o[resp[1]][1] + " " + (resp[3] === 0
      ? "Com o modelo pronto, o padrão se mantém quando a agenda encher."
      : "Você marcou " + Q[3].o[resp[3]][0].toLowerCase() + " de papelada por semana. Com o modelo pronto, sobra para você a parte que é sua: pensar no caso e preencher.");
    el("resPerfil").textContent = Q[0].o[resp[0]][1];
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
  try { if (localStorage.getItem("kit_pix")) { resp = [0, 0, 1, 1]; resultado(); } } catch (e) {}
})();
