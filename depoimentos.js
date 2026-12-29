/* =====================================================================
   DEPOIMENTOS REAIS DE COMPRADORES — Kit ABA
   ---------------------------------------------------------------------
   COMO USAR: cole na lista abaixo as mensagens REAIS recebidas de quem
   comprou, com autorização para publicar (primeiro nome + profissão +
   texto). Enquanto a lista estiver vazia, a seção "Quem já usou o kit"
   fica oculta e só as conversas ilustrativas aparecem na página.

   Exemplo de item:
     { nome: "Mariana S.", cargo: "Terapeuta ABA", texto: "Usei o PEI clínico...", quando: "há 4 dias" }
   ===================================================================== */
window.DEPOIMENTOS = [
  // { nome: "", cargo: "", texto: "", quando: "" },
];

(function () {
  "use strict";
  var secao = document.getElementById("depoimentos");
  var lista = document.getElementById("depLista");
  if (!secao || !lista) return;

  // Só considera itens com nome e texto preenchidos (ignora o modelo comentado)
  var dados = (window.DEPOIMENTOS || []).filter(function (d) {
    return d && typeof d.nome === "string" && d.nome.trim() && typeof d.texto === "string" && d.texto.trim();
  });
  if (!dados.length) return; // mantém a seção oculta

  function iniciais(nome) {
    var p = nome.replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/);
    return ((p[0] || "").charAt(0) + (p.length > 1 ? p[p.length - 1].charAt(0) : "")).toUpperCase();
  }

  dados.forEach(function (d) {
    var li = document.createElement("li");
    li.className = "dep__item";

    var card = document.createElement("figure");
    card.className = "dep__card";

    var quote = document.createElement("blockquote");
    quote.textContent = "“" + d.texto.trim() + "”";

    var cap = document.createElement("figcaption");
    var av = document.createElement("span");
    av.className = "dep__av";
    av.setAttribute("aria-hidden", "true");
    av.textContent = iniciais(d.nome);

    var who = document.createElement("span");
    who.className = "dep__who";
    var forte = document.createElement("strong");
    forte.textContent = d.nome.trim();
    var small = document.createElement("small");
    small.textContent = [d.cargo, d.quando].filter(function (v) { return typeof v === "string" && v.trim(); }).join(" · ");
    who.appendChild(forte);
    if (small.textContent) who.appendChild(small);

    cap.appendChild(av);
    cap.appendChild(who);
    card.appendChild(quote);
    card.appendChild(cap);
    li.appendChild(card);
    lista.appendChild(li);
  });

  // Com pelo menos um depoimento real, a seção aparece acima das conversas ilustrativas
  secao.hidden = false;
})();
