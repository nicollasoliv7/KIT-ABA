/* Checkout na própria página (SyncPay). */
(function () {
  var F = window.FUNIL, C = F && F.config;
  if (!C || !C.checkoutProprio) return;
  var cfg = null, dlg, pedido = null, timer = 0, prazoPix = 0, oferta = "kit", eventoIC = "", ultimoCta = null;
  // [PENDENTE] confirmar a validade do Pix na SyncPay. A tela considera 30 minutos.
  var PIX_MIN = 30;
  var ENTREGA = { bump1: ["Veja a evolução da criança em gráfico sem montar a planilha.", "1 planilha em Excel"],
    bump2: ["Organize a semana, as sessões e as pendências num lugar só.", "guia curto, 5 modelos em Word e PDF e 1 planilha"],
    bump3: ["Tenha o recado para a família e a escola já começado.", "6 textos em Word e PDF"] };
  var BUMPS = ["bump1", "bump2", "bump3"];
  var CAPAS = { bump1: "bump-1-graficos-v2", bump2: "bump-2-rotina-v2", bump3: "bump-3-comunicacao-v2" };
  var brl = function (v) { return "R$\u00a0" + v.toFixed(2).replace(".", ","); };
  var el = function (s) { return dlg.querySelector(s); };
  var cookie = function (n) { var m = document.cookie.match("(?:^|; )" + n + "=([^;]*)"); return m ? m[1] : ""; };
  function api(u, corpo) {
    return fetch(u, corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {})
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.erro || "Erro. Tente de novo."); return d; }); });
  }
  function px(nome, lista, valor, id) {
    if (window.fbq) fbq("track", nome, { content_ids: lista, content_type: "product", num_items: lista.length, value: valor, currency: "BRL" }, { eventID: id });
  }
  // Dados de rastreio que vão junto com o pedido (o servidor repassa à Meta).
  function rastreio() {
    var a = F.atribuicao ? F.atribuicao() : { utm: F.utms() };
    return {
      utm: a.utm || F.utms(), atribuicao: a,
      fbp: cookie("_fbp"), fbc: F.fbc ? F.fbc() : cookie("_fbc"),
      vid: F.visitante(), pagina: location.href,
      contexto: F.contextoClique ? F.contextoClique(ultimoCta) : { paginaId: F.paginaId ? F.paginaId() : "", posicao: "cta" }
    };
  }

  // Clique antes de o servidor responder: guarda a oferta e abre assim que der. Se o servidor falhar, avisa.
  var espera = "", falhou = false;
  function indisponivel() { espera = ""; alert("Não foi possível abrir o pagamento agora. Tente de novo em instantes ou escreva para " + C.emailSuporte + "."); }
  function semServidor() { falhou = true; if (espera) indisponivel(); }
  // Intercepta todos os botões de compra (inclusive das páginas de saída).
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-cta], a[data-oferta]");
    if (!a) return;
    e.preventDefault();
    ultimoCta = a;
    var o = a.getAttribute("data-oferta") || "kit";
    if (cfg) abrir(o); else if (falhou) indisponivel(); else { espera = o; buscarConfig(); }
  }, true);

  var buscando = false;
  function buscarConfig() {
    if (cfg || buscando || falhou) return;
    buscando = true;
    api("/api/config").then(function (d) {
      buscando = false;
      if (!d.ativo) return semServidor();
      cfg = d; montar();
      if (espera) abrir(espera);
    }).catch(function () { buscando = false; semServidor(); });
  }
  function agendarConfig() {
    if ("requestIdleCallback" in window) requestIdleCallback(buscarConfig, { timeout: 1600 });
    else setTimeout(buscarConfig, 1);
  }
  if (document.readyState === "complete") agendarConfig();
  else window.addEventListener("load", agendarConfig, { once: true });

  function campo(nome, rotulo, extra) {
    return '<label>' + rotulo + '<input name="' + nome + '" ' + (extra || "") + '><small class="ck__e" aria-live="polite"></small></label>';
  }
  function montar() {
    var p = cfg.produtos;
    dlg = document.createElement("dialog");
    dlg.className = "ck";
    dlg.setAttribute("aria-labelledby", "ck-t");
    dlg.innerHTML =
      '<button type="button" class="ck__x" aria-label="Fechar">×</button>' +
      '<div class="ck__topo"><img src="assets/capa-painel-mini.webp" alt="" width="240" height="272" loading="lazy" decoding="async"><p><strong>Kit ABA</strong>43 documentos e 7 bônus</p></div>' +
      '<form novalidate><div class="ck__corpo">' +
      (cfg.demo ? '<p class="ck__demo">MODO TESTE: nada é cobrado. Não use dados reais de cartão.</p>' : "") +
      '<h2 id="ck-t">Finalize seu pedido</h2>' +
      // Linha de confiança no topo do formulário (credibilidade)
      '<p class="ck__seguro">Pagamento único, sem mensalidade · Pix ou cartão pela SyncPay</p>' +
      campo("nome", "Nome completo", 'autocomplete="name"') +
      campo("email", "E-mail (é para onde vão os arquivos)", 'type="email" autocomplete="email"') +
      '<fieldset><legend>Quer levar junto? (opcional)</legend>' + BUMPS.map(function (k) {
        return '<label class="ck__bump"><input type="checkbox" name="bumps" value="' + k + '"><img src="assets/' + CAPAS[k] + '.webp" alt="" width="450" height="600" loading="lazy"><span><strong>' + p[k].nome + '</strong>' + ENTREGA[k][0] + " Você recebe: " + ENTREGA[k][1] + ".</span><b>+ " + brl(p[k].valor) + "</b></label>";
      }).join("") + "</fieldset>" +
      (cfg.cartao ? '<div class="ck__met"><label><input type="radio" name="metodo" value="pix" checked> Pix</label><label><input type="radio" name="metodo" value="cartao"> Cartão</label></div>' +
        '<div class="ck__card" hidden>' + campo("numero", "Número do cartão", 'inputmode="numeric" autocomplete="cc-number"') +
        campo("titular", "Nome no cartão", 'autocomplete="cc-name"') +
        // A SyncPay exige CPF no cartão (não no Pix).
        campo("cpf", "CPF do comprador (exigido para cartão)", 'inputmode="numeric"') +
        '<div class="ck__linha">' + campo("validade", "Validade (MM/AA)", 'autocomplete="cc-exp" placeholder="MM/AA"') + campo("cvv", "CVV", 'inputmode="numeric" autocomplete="cc-csc"') + "</div></div>" : "") +
      '<div class="ck__info"><p><strong>O que chega:</strong> links para baixar os arquivos, no seu e-mail, depois que o pagamento é confirmado.</p>' +
      "<p><strong>Garantia:</strong> 7 dias. Se não servir, peça o reembolso.</p>" +
      "<p><strong>Privacidade:</strong> os dados do cartão são enviados direto para a SyncPay e não ficam salvos neste site.</p>" +
      "<p><strong>Suporte:</strong> <a href=\"mailto:" + C.emailSuporte + '">' + C.emailSuporte + "</a></p>" +
      '<p><a href="termos.html" target="_blank">Termos de uso</a> · <a href="privacidade.html" target="_blank">Privacidade</a> · Pagamento processado pela SyncPay.</p></div></div>' +
      // Aviso de sessão no rodapé fixo do checkout (texto ajustado em atualizar() conforme a oferta)
      '<div class="ck__barra"><p class="ck__erro" role="alert"></p>' +
      '<p class="ck__aviso ck__aviso--sessao" hidden></p>' +
      '<details><summary><span>Total</span><strong class="ck__total"></strong></summary><ul class="ck__resumo"></ul></details>' +
      '<button class="btn btn--xl ck__pagar" type="submit">Gerar Pix</button></div></form>' +
      '<div class="ck__fim" hidden></div>';
    document.body.appendChild(dlg);
    // Atualiza a menção ao processador de pagamento na página.
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) n.nodeValue = n.nodeValue.replace("Pagamento pela Perfect Pay.", "Pagamento pela SyncPay.");
    el(".ck__x").onclick = function () { dlg.close(); };
    el("form").addEventListener("change", atualizar);
    el("form").addEventListener("input", function (e) { marcarErro(e.target, ""); });
    el("form").addEventListener("submit", enviar);
  }

  function itens() {
    var l = [oferta];
    dlg.querySelectorAll("[name=bumps]:checked").forEach(function (c) { l.push(c.value); });
    return l;
  }
  function soma() { return itens().reduce(function (s, k) { return s + cfg.produtos[k].valor; }, 0); }
  function cartao() { var r = el("[name=metodo]:checked"); return !!r && r.value === "cartao"; }
  function atualizar() {
    el(".ck__total").textContent = brl(soma());
    el(".ck__resumo").innerHTML = itens().map(function (k) {
      var nome = k === "kit" ? 'Kit ABA <s>' + brl(127) + "</s>" : cfg.produtos[k].nome;
      return "<li><span>" + nome + "</span><span>" + brl(cfg.produtos[k].valor) + "</span></li>";
    }).join("");
    if (cfg.cartao) el(".ck__card").hidden = !cartao();
    el(".ck__pagar").textContent = cartao() ? "Pagar " + brl(soma()) : "Gerar Pix de " + brl(soma());
    // Linha de confiança: âncora de preço (só no kit) + condições reais da compra
    var seguro = el(".ck__seguro");
    if (seguro) {
      var base = cfg.produtos[oferta] ? cfg.produtos[oferta].valor : cfg.produtos.kit.valor;
      seguro.textContent = (oferta === "kit" ? "De " + brl(127) + " por " + brl(base) : "Condição de " + brl(base)) + " · pagamento único, sem mensalidade · Pix ou cartão pela SyncPay";
    }
    // Aviso de expiração da oferta desta sessão (só aparece nas ofertas kit/downsell/saida, não no upsell)
    var aviso = el(".ck__aviso--sessao");
    if (aviso) {
      var ehUpsell = oferta === "upsell";
      aviso.hidden = ehUpsell;
      if (!ehUpsell) {
        aviso.textContent = oferta === "kit"
          ? "Oferta de R$ 37 válida só nesta sessão: se você fechar a página antes de finalizar a compra, ela expira."
          : "Condição de " + brl(cfg.produtos[oferta].valor) + " válida só nesta sessão: se você fechar a página antes de finalizar a compra, ela expira.";
      }
    }
  }
  function abrir(o) {
    // Fecha o pop-up de saída (quando existe) para ele não reaparecer atrás do checkout.
    var sd = document.getElementById("saida"); if (sd && sd.open) sd.close();
    oferta = o;
    if (el(".ck__fim").hidden || !pedido) { pedido = null; voltarAoFormulario(); }
    atualizar();
    if (!eventoIC) {
      eventoIC = "ic-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
      px("InitiateCheckout", itens(), soma(), eventoIC);
    }
    dlg.showModal();
  }
  function voltarAoFormulario() {
    clearInterval(timer); clearTimeout(prazoPix);
    el("form").hidden = false; el(".ck__fim").hidden = true; el(".ck__erro").textContent = "";
  }

  function cpfOk(c) {
    if (!/^\d{11}$/.test(c) || /^(\d)\1{10}$/.test(c)) return false;
    return [9, 10].every(function (n) {
      var s = 0; for (var i = 0; i < n; i++) s += c[i] * (n + 1 - i);
      return (s * 10 % 11) % 10 === +c[n];
    });
  }
  function marcarErro(input, msg) {
    var e = input && input.parentNode && input.parentNode.querySelector(".ck__e");
    if (!e) return;
    e.textContent = msg;
    input.setAttribute("aria-invalid", msg ? "true" : "false");
  }
  function validar(f) {
    var so = function (v) { return v.replace(/\D/g, ""); };
    var regras = [
      [f.nome, f.nome.value.trim().split(/\s+/).length >= 2, "Digite nome e sobrenome."],
      [f.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()), "Confira o e-mail."]
    ];
    if (cartao()) regras.push(
      [f.cpf, cpfOk(so(f.cpf.value)), "Confira o CPF."],
      [f.numero, /^\d{13,19}$/.test(so(f.numero.value)), "Confira o número do cartão."],
      [f.titular, f.titular.value.trim().length > 2, "Digite o nome como está no cartão."],
      [f.validade, /^(0[1-9]|1[0-2])\s*\/\s*(\d{2}|\d{4})$/.test(f.validade.value.trim()), "Use MM/AA."],
      [f.cvv, /^\d{3,4}$/.test(f.cvv.value.trim()), "3 ou 4 números."]);
    var primeiro = null;
    regras.forEach(function (r) { marcarErro(r[0], r[1] ? "" : r[2]); if (!r[1] && !primeiro) primeiro = r[0]; });
    if (primeiro) primeiro.focus();
    return !primeiro;
  }

  function tokenizar(f) {
    var v = f.validade.value.split("/");
    // Modo teste: cartão terminado em 0002 simula recusa.
    if (cfg.demo) return Promise.resolve(/0002$/.test(f.numero.value.replace(/\D/g, "")) ? "card_token.recusado" : "card_token.teste");
    return fetch(cfg.tokenUrl, { method: "POST", headers: { "Content-Type": "application/json", "X-Public-Key": cfg.chavePublica },
      body: JSON.stringify({ card: { number: f.numero.value.replace(/\D/g, ""), holder_name: f.titular.value.trim(), expiry_month: (v[0] || "").trim(), expiry_year: (v[1] || "").trim(), cvv: f.cvv.value.trim() } }) })
      .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error("Confira os dados do cartão."); return d.data.token; }); });
  }

  function enviar(e) {
    e.preventDefault();
    var f = el("form").elements, botao = el(".ck__pagar"), erro = el(".ck__erro");
    erro.textContent = "";
    if (botao.disabled || !validar(f)) return;
    botao.disabled = true;
    botao.textContent = cartao() ? "Processando o cartão…" : "Gerando o Pix…";
    var corpo = { nome: f.nome.value, email: f.email.value, cpf: cartao() ? f.cpf.value : "",
      oferta: oferta, bumps: itens().slice(1), metodo: cartao() ? "cartao" : "pix",
      eventoCheckout: eventoIC };
    Object.assign(corpo, rastreio());
    (cartao() ? tokenizar(f).then(function (t) { corpo.cardToken = t; }) : Promise.resolve())
      .then(function () { return api("/api/pedido", corpo); })
      .then(function (d) { botao.disabled = false; atualizar(); if (d.id) px("AddPaymentInfo", d.itens, d.valor, "api-" + d.id); esperar(d); })
      .catch(function (x) { botao.disabled = false; atualizar(); erro.textContent = x.message === "Failed to fetch" ? "Sem conexão. Confira a internet e tente de novo." : x.message; });
  }

  function esperar(d) {
    pedido = d;
    var fim = el(".ck__fim");
    el("form").hidden = true; fim.hidden = false;
    fim.innerHTML = (cfg.demo ? '<p class="ck__demo">MODO TESTE: nada é cobrado.</p>' : "") + (d.pix
      ? "<h3>Pix gerado: " + brl(d.valor) + "</h3><p>Aponte a câmera do banco para o QR ou use o <b>Pix copia e cola</b>.</p>" +
        '<div class="ck__qr"></div><textarea readonly rows="3" aria-label="Código Pix copia e cola"></textarea>' +
        '<button type="button" class="btn btn--xl ck__copiar">Copiar código Pix</button><p class="ck__st" role="status">Aguardando o pagamento…</p>' +
        // Mensagem de oferta da sessão enquanto o Pix não é pago
        '<p class="ck__aviso ck__aviso--sessao">Sua oferta de ' + brl(d.valor) + ' só fica garantida depois que o pagamento for confirmado. Se você sair antes de finalizar, ela expira.</p>'
      : '<h3>Pagamento em análise</h3><p class="ck__st" role="status">Não pague de novo: a confirmação chega no seu e-mail.</p>' +
        '<p class="ck__aviso ck__aviso--sessao">Sua oferta de ' + brl(d.valor) + ' só fica garantida depois que o pagamento for confirmado. Se você sair antes de finalizar, ela expira.</p>');
    if (d.pix) {
      el("textarea").value = d.pix;
      el(".ck__copiar").onclick = function () {
        var b = this, falhou = function () { el("textarea").select(); b.textContent = "Selecionado: copie o código"; };
        if (!navigator.clipboard) return falhou();
        navigator.clipboard.writeText(d.pix).then(function () { b.textContent = "Código copiado"; }, falhou);
      };
      qr(el(".ck__qr"), d.pix);
    }
    clearInterval(timer); clearTimeout(prazoPix);
    if (cfg.demo) {
      teste(fim, "Simular pagamento (teste)", function () { var ok = function () { confirmado(d.id, { valor: d.valor, itens: d.itens }); }; api("/api/simular", { id: d.id }).then(ok, ok); });
      if (d.pix) teste(fim, "Simular Pix expirado (teste)", function () { expirou(); });
    }
    if (d.id || d.pedidoLocalId) timer = setInterval(consultar, 5000);
    if (d.pix) prazoPix = setTimeout(expirou, PIX_MIN * 60000);
  }
  function teste(onde, texto, acao) {
    var s = document.createElement("button");
    s.type = "button"; s.className = "link"; s.textContent = texto; s.onclick = acao;
    onde.appendChild(s);
  }
  function expirou() {
    clearInterval(timer); clearTimeout(prazoPix);
    pedido = null;
    el(".ck__fim").innerHTML = "<h3>Este Pix expirou</h3><p>Não pague o código antigo. Se você já pagou, não pague outra vez: escreva para " + C.emailSuporte + '.</p><button type="button" class="btn btn--xl">Gerar um novo Pix</button>';
    el(".ck__fim button").onclick = function () { voltarAoFormulario(); atualizar(); };
  }

  function qr(alvo, texto) {
    var s = document.createElement("script");
    s.src = "vendor/qrcode.js";
    s.onload = function () { var q = window.qrcode(0, "M"); q.addData(texto); q.make(); alvo.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };
    document.head.appendChild(s);
  }

  function consultar() {
    if (!pedido || (!pedido.id && !pedido.pedidoLocalId)) return;
    var id = pedido.id, local = pedido.pedidoLocalId;
    var q = id ? "/api/status?id=" + id : "/api/status?local=" + local;
    api(q).then(function (s) {
      if (s.id && pedido && !pedido.id) pedido.id = s.id;
      if (s.status === "pending" || (id && pedido.id !== id)) return;
      clearInterval(timer);
      if (s.status !== "completed") {
        clearTimeout(prazoPix); pedido = null;
        el(".ck__fim").innerHTML = '<h3>Pagamento não aprovado</h3><p>Nada foi entregue. Confira os dados, tente outro cartão ou pague com Pix.</p><button type="button" class="btn btn--xl">Tentar de novo</button>';
        el(".ck__fim button").onclick = function () { voltarAoFormulario(); atualizar(); };
        return;
      }
      confirmado(s.id || id, s);
    }).catch(function () {});
  }

  function confirmado(id, s) {
    clearInterval(timer); clearTimeout(prazoPix);
    try { localStorage.setItem("kit_comprou", "1"); } catch (e) {}
    try { if (id) localStorage.setItem("kit_pedido_id", id); } catch (e) {}
    var chave = "funil_purchase_" + id;
    var ja = false;
    try { ja = !!(localStorage.getItem(chave) || sessionStorage.getItem(chave)); } catch (e) {}
    if (!ja) {
      try { localStorage.setItem(chave, "1"); } catch (e) {}
      try { sessionStorage.setItem(chave, "1"); } catch (e) {}
      px("Purchase", s.itens, s.valor, id);
    }
    var up = s.itens.indexOf("upsell") === -1, u = cfg.produtos.upsell;
    // Mensagem após finalizar a compra: a condição valia só para quem finalizasse antes de sair
    el(".ck__fim").innerHTML = '<p class="ck__aviso ck__aviso--ok">Compra finalizada com a condição desta sessão. Ela era válida somente se você finalizasse a compra agora — se saísse antes, expiraria.</p>' +
      "<h3>Pagamento confirmado</h3><p>Os arquivos vão para o seu e-mail. Olhe também o spam.</p>" +
      (up ? '<div class="ck__up"><p><strong>Quer os programas já escritos?</strong> ' + u.nome + ": 20 programas, folha de análise de tarefa e checklist, por " + brl(u.valor) +
        '. É uma compra à parte.</p><button type="button" class="btn btn--xl">Sim, gerar Pix de ' + brl(u.valor) + '</button><button type="button" class="link">Não, obrigado</button></div>' : "");
    var b = el(".ck__up button");
    if (!b) return;
    el(".ck__up .link").onclick = function () { el(".ck__up").remove(); };
    b.onclick = function () {
      b.disabled = true; b.textContent = "Gerando o Pix…";
      var ic = "ic-up-" + id;
      px("InitiateCheckout", ["upsell"], u.valor, ic);
      var ctx = rastreio();
      ctx.contexto = { paginaId: F.paginaId ? F.paginaId() : "", posicao: "upsell_modal", ctaId: "upsell-modal", paginaEntrada: ctx.atribuicao && ctx.atribuicao.paginaEntrada, paginaPrimeiroToque: ctx.atribuicao && ctx.atribuicao.paginaPrimeiroToque };
      api("/api/pedido", Object.assign({ upsellDe: id, eventoCheckout: ic }, ctx))
        .then(function (d) { if (d.id) px("AddPaymentInfo", d.itens, d.valor, "api-" + d.id); esperar(d); })
        .catch(function (x) { b.disabled = false; b.textContent = x.message; });
    };
  }
})();
