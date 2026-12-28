/* Checkout na própria página (SyncPay). Volta para a Perfect Pay sozinho se
   CONFIG_FUNIL.checkoutProprio for false ou se o servidor não estiver pronto. */
(function () {
  var F = window.FUNIL, C = F && F.config;
  if (!C || !C.checkoutProprio) return;
  var cfg = null, dlg, pedido = null, timer = 0, oferta = "kit", eventoIC = "";
  // Página de produto único: <body data-produto="vbmapp">, sem adicionais nem oferta depois da compra.
  var SOLO = document.body.getAttribute("data-produto");
  if (SOLO) oferta = SOLO;
  var BUMPS = SOLO ? [] : ["bump1", "bump2", "bump3"];
  var brl = function (v) { return "R$\u00a0" + v.toFixed(2).replace(".", ","); };
  var el = function (s) { return dlg.querySelector(s); };
  var cookie = function (n) { var m = document.cookie.match("(?:^|; )" + n + "=([^;]*)"); return m ? m[1] : ""; };
  function api(u, corpo) {
    return fetch(u, corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {})
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.erro || "Erro. Tente de novo."); return d; }); });
  }
  function px(nome, dados, id) { if (window.fbq) fbq("track", nome, dados, { eventID: id }); }

  api("/api/config").then(function (d) { if (d.ativo && (!SOLO || d[SOLO])) { cfg = d; montar(); } }).catch(function () {});

  function montar() {
    var p = cfg.produtos;
    dlg = document.createElement("dialog");
    dlg.className = "ck";
    dlg.setAttribute("aria-labelledby", "ck-t");
    dlg.innerHTML =
      '<button type="button" class="ck__x" aria-label="Fechar">×</button>' +
      (cfg.demo ? '<p class="ck__demo">MODO TESTE: nada é cobrado. Não use dados de cartão reais.</p>' : "") +
      '<h2 id="ck-t">Finalize seu pedido</h2>' +
      '<form novalidate>' +
      '<label>Nome completo<input name="nome" autocomplete="name" required></label>' +
      '<label>E-mail (é para onde vão os arquivos)<input name="email" type="email" autocomplete="email" required></label>' +
      '<label>CPF<input name="cpf" inputmode="numeric" required></label>' +
      '<label>Celular com DDD<input name="telefone" type="tel" autocomplete="tel-national" required></label>' +
      (BUMPS.length ? '<fieldset><legend>Quer levar junto?</legend>' : '') + BUMPS.map(function (k) {
        return '<label class="ck__bump"><input type="checkbox" name="bumps" value="' + k + '"><span>' + p[k].nome + '</span><b>+ ' + brl(p[k].valor) + "</b></label>";
      }).join("") + (BUMPS.length ? "</fieldset>" : "") +
      (cfg.cartao ? '<div class="ck__met"><label><input type="radio" name="metodo" value="pix" checked> Pix</label><label><input type="radio" name="metodo" value="cartao"> Cartão</label></div>' +
        '<div class="ck__card" hidden><label>Número do cartão<input name="numero" inputmode="numeric" autocomplete="cc-number"></label>' +
        '<label>Nome no cartão<input name="titular" autocomplete="cc-name"></label>' +
        '<div class="ck__linha"><label>Validade (MM/AA)<input name="validade" autocomplete="cc-exp" placeholder="MM/AA"></label><label>CVV<input name="cvv" inputmode="numeric" autocomplete="cc-csc"></label></div></div>' : "") +
      '<p class="ck__total">Total <strong></strong></p>' +
      '<p class="ck__erro" role="alert"></p>' +
      '<button class="btn btn--xl ck__pagar" type="submit">Gerar Pix</button>' +
      '<p class="ck__fine">Pagamento processado pela SyncPay. 7 dias de garantia.</p></form>' +
      '<div class="ck__fim" hidden></div>';
    document.body.appendChild(dlg);
    // Atualiza a menção ao processador de pagamento na página.
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) n.nodeValue = n.nodeValue.replace("Pagamento pela Perfect Pay.", "Pagamento pela SyncPay.");
    el(".ck__x").onclick = function () { dlg.close(); };
    el("form").addEventListener("change", atualizar);
    el("form").addEventListener("submit", enviar);

    // Intercepta todos os botões de compra (inclusive pop-up e página de saída).
    document.addEventListener("click", function (e) {
      var a = e.target.closest("a[data-cta], #saidaBtn, a[data-oferta]");
      if (!a) return;
      e.preventDefault();
      var saida = (a.id === "saidaBtn" || a.hasAttribute("data-oferta")) && !window.KIT_ENCERRADA;
      abrir(SOLO || (saida ? "saida" : "kit"));
    }, true);
  }

  function itens() {
    var l = [oferta];
    dlg.querySelectorAll("[name=bumps]:checked").forEach(function (c) { l.push(c.value); });
    return l;
  }
  function soma() { return itens().reduce(function (s, k) { return s + cfg.produtos[k].valor; }, 0); }
  function cartao() { var r = el("[name=metodo]:checked"); return !!r && r.value === "cartao"; }
  function atualizar() {
    el(".ck__total strong").textContent = brl(soma());
    if (cfg.cartao) el(".ck__card").hidden = !cartao();
    el(".ck__pagar").textContent = cartao() ? "Pagar " + brl(soma()) : "Gerar Pix de " + brl(soma());
  }
  function abrir(o) {
    var s = document.getElementById("saida"); if (s && s.open) s.close();
    oferta = o; atualizar();
    if (!eventoIC) {
      eventoIC = "ic-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
      px("InitiateCheckout", { value: soma(), currency: "BRL" }, eventoIC);
    }
    dlg.showModal();
  }

  function tokenizar(f) {
    var v = f.validade.value.split("/");
    if (cfg.demo) return Promise.resolve("card_token.teste");
    return fetch(cfg.tokenUrl, { method: "POST", headers: { "Content-Type": "application/json", "X-Public-Key": cfg.chavePublica },
      body: JSON.stringify({ card: { number: f.numero.value.replace(/\D/g, ""), holder_name: f.titular.value.trim(), expiry_month: (v[0] || "").trim(), expiry_year: (v[1] || "").trim(), cvv: f.cvv.value.trim() } }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error("Confira os dados do cartão."); return d.data.token; }); });
  }

  function enviar(e) {
    e.preventDefault();
    var f = el("form").elements, botao = el(".ck__pagar"), erro = el(".ck__erro");
    erro.textContent = ""; botao.disabled = true;
    var corpo = { nome: f.nome.value, email: f.email.value, cpf: f.cpf.value, telefone: f.telefone.value,
      oferta: oferta, bumps: itens().slice(1), metodo: cartao() ? "cartao" : "pix",
      utm: F.utms(), fbp: cookie("_fbp"), fbc: cookie("_fbc"), pagina: location.href, eventoCheckout: eventoIC };
    (cartao() ? tokenizar(f).then(function (t) { corpo.cardToken = t; }) : Promise.resolve())
      .then(function () { return api("/api/pedido", corpo); })
      .then(esperar)
      .catch(function (x) { erro.textContent = x.message; })
      .then(function () { botao.disabled = false; });
  }

  function esperar(d) {
    pedido = d;
    var fim = el(".ck__fim");
    el("form").hidden = true; fim.hidden = false;
    fim.innerHTML = d.pix
      ? '<p>Pague <strong>' + brl(d.valor) + '</strong> no app do seu banco, em <b>Pix copia e cola</b>.</p>' +
        '<div class="ck__qr"></div><textarea readonly rows="3"></textarea>' +
        '<button type="button" class="btn btn--xl ck__copiar">Copiar código Pix</button><p class="ck__st">Aguardando o pagamento…</p>'
      : '<p class="ck__st">Pagamento em análise. Não pague de novo: a confirmação chega no seu e-mail.</p>';
    if (d.pix) {
      el("textarea").value = d.pix;
      el(".ck__copiar").onclick = function () {
        var b = this;
        navigator.clipboard.writeText(d.pix).then(function () { b.textContent = "Código copiado"; }, function () { el("textarea").select(); });
      };
      qr(el(".ck__qr"), d.pix);
    }
    if (cfg.demo) {
      var s = document.createElement("button");
      s.type = "button"; s.className = "link"; s.textContent = "Simular pagamento (teste)";
      s.onclick = function () { clearInterval(timer); var ok = function () { confirmado(d.id, { valor: d.valor, itens: d.itens }); }; api("/api/simular", { id: d.id }).then(ok, ok); };
      fim.appendChild(s);
    }
    clearInterval(timer);
    if (d.id) timer = setInterval(consultar, 5000);
  }

  function qr(alvo, texto) {
    var s = document.createElement("script");
    s.src = "vendor/qrcode.js";
    s.onload = function () { var q = window.qrcode(0, "M"); q.addData(texto); q.make(); alvo.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };
    document.head.appendChild(s);
  }

  function consultar() {
    if (!pedido || !pedido.id) return;
    var id = pedido.id;
    api("/api/status?id=" + id).then(function (s) {
      if (s.status === "pending" || pedido.id !== id) return;
      clearInterval(timer);
      if (s.status !== "completed") { el(".ck__st").textContent = "O pagamento não foi aprovado. Feche e tente de novo."; return; }
      confirmado(id, s);
    }).catch(function () {});
  }

  function confirmado(id, s) {
      var chave = "funil_purchase_" + id;
      try { if (!sessionStorage.getItem(chave)) { sessionStorage.setItem(chave, "1"); px("Purchase", { value: s.valor, currency: "BRL" }, id); } } catch (e) {}
      var up = !SOLO && s.itens.indexOf("upsell") === -1;
      el(".ck__fim").innerHTML = "<h3>Pagamento confirmado</h3><p>Os arquivos vão para o seu e-mail. Olhe também o spam.</p>" +
        (up ? '<div class="ck__up"><p><strong>' + cfg.produtos.upsell.nome + "</strong> por " + brl(cfg.produtos.upsell.valor) +
          ': 20 programas já escritos para adaptar.</p><button type="button" class="btn btn--xl">Sim, gerar Pix</button></div>' : "");
      var b = el(".ck__up button");
      if (b) b.onclick = function () {
        b.disabled = true;
        api("/api/pedido", { upsellDe: id, pagina: location.href }).then(esperar).catch(function (x) { b.disabled = false; b.textContent = x.message; });
      };
  }
})();
