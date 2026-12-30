(function () {
  var token = "";
  var el = function (id) { return document.getElementById(id); };
  function brl(v) { return "R$ " + Number(v || 0).toFixed(2).replace(".", ","); }
  function tabela(cols, rows) {
    return "<table><thead><tr>" + cols.map(function (c) { return "<th>" + c + "</th>"; }).join("") + "</tr></thead><tbody>" +
      rows.map(function (r) { return "<tr>" + r.map(function (c) { return "<td>" + String(c ?? "") + "</td>"; }).join("") + "</tr>"; }).join("") +
      "</tbody></table>";
  }
  function qs() {
    var p = new URLSearchParams();
    ["de", "ate", "pagina_compra", "pagina_entrada", "produto", "metodo", "status", "utm_source"].forEach(function (k) {
      if (el(k).value) p.set(k, el(k).value);
    });
    return p.toString();
  }
  function carregar(csv) {
    el("erro").hidden = true;
    var url = "/api/relatorio" + (qs() ? "?" + qs() : "") + (csv ? (qs() ? "&" : "?") + "formato=csv" : "");
    return fetch(url, { headers: { Authorization: "Bearer " + token } }).then(function (r) {
      if (r.status === 401) throw new Error("Token inválido.");
      if (!r.ok) throw new Error("Não foi possível ler o relatório.");
      return csv ? r.blob() : r.json();
    });
  }
  function render(d) {
    var r = d.resumo || {};
    el("resumo").innerHTML = [
      ["Pedidos criados", r.pedidos_criados], ["Pedidos pagos", r.pedidos_pagos],
      ["Receita bruta", brl(r.receita_bruta)], ["Receita líquida", brl(r.receita_liquida)],
      ["Ticket médio", brl(r.ticket_medio)], ["Reembolsos", r.reembolsos],
      ["Chargebacks", r.chargebacks], ["MED em aberto", r.med_aberto],
      ["Após estornos", brl(r.receita_apos_estornos)], ["Taxa de pagamento", ((r.taxa_pagamento || 0) * 100).toFixed(1) + "%"]
    ].map(function (x) { return '<div class="card"><strong>' + x[0] + "</strong><div>" + x[1] + "</div></div>"; }).join("");
    el("produtos").innerHTML = tabela(["Produto", "Qtde", "Receita", "Adesão"], (d.por_produto || []).map(function (p) {
      return [p.sku, p.quantidade, brl((p.receita_centavos || 0) / 100), p.adesao == null ? "—" : ((p.adesao * 100).toFixed(1) + "%")];
    }));
    el("paginas").innerHTML = tabela(["Página", "Pedidos", "Receita"], (d.por_pagina_compra || []).map(function (p) { return [p.chave, p.pedidos, brl(p.receita_centavos / 100)]; }));
    el("entradas").innerHTML = tabela(["Entrada", "Pedidos", "Receita"], (d.por_pagina_entrada || []).map(function (p) { return [p.chave, p.pedidos, brl(p.receita_centavos / 100)]; }));
    el("matriz").innerHTML = tabela(["Produto", "Página", "Qtde", "Receita"], (d.matriz || []).map(function (p) { return [p.produto, p.pagina, p.quantidade, brl(p.receita_centavos / 100)]; }));
    el("campanhas").innerHTML = tabela(["Source", "Medium", "Campaign", "Content", "Term", "Pedidos", "Receita"], (d.por_campanha || []).map(function (p) {
      return [p.utm_source, p.utm_medium, p.utm_campaign, p.utm_content, p.utm_term, p.pedidos, brl(p.receita_centavos / 100)];
    }));
    el("dias").innerHTML = tabela(["Dia", "Pedidos", "Receita"], (d.por_dia || []).map(function (p) { return [p.dia, p.pedidos, brl(p.receita_centavos / 100)]; }));
    el("metodos").innerHTML = tabela(["Método", "Pedidos", "Receita"], (d.por_metodo || []).map(function (p) { return [p.metodo, p.pedidos, brl(p.receita_centavos / 100)]; }));
    el("saude").textContent = JSON.stringify(d.saude || {}, null, 2);
  }
  el("acesso").addEventListener("submit", function (e) {
    e.preventDefault();
    token = el("token").value;
    carregar(false).then(function (d) { el("painel").hidden = false; render(d); }).catch(function (x) { el("erro").hidden = false; el("erro").textContent = x.message; });
  });
  el("filtrar").onclick = function () { carregar(false).then(render).catch(function (x) { el("erro").hidden = false; el("erro").textContent = x.message; }); };
  el("csv").onclick = function () {
    carregar(true).then(function (b) {
      var a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = "relatorio-kit-aba.csv"; a.click();
    }).catch(function (x) { el("erro").hidden = false; el("erro").textContent = x.message; });
  };
})();
