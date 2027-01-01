/* Checkout na própria página (SyncPay), em 3 passos: 1. Pedido e dados, 2. Pagamento (forma de pagar e tela do Pix), 3. Acesso.
   O Pix gerado fica guardado neste navegador por 30 min: fechar, recarregar ou ir ao app do banco não perde o código.
   O link ?pagar= do e-mail de lembrete reabre o mesmo pedido, sem pedir os dados de novo. */
(function () {
  var F = window.FUNIL, C = F && F.config;
  if (!C || !C.checkoutProprio) return;
  var cfg = null, dlg, pedido = null, timer = 0, prazoPix = 0, oferta = "kit", eventoIC = "", ultimoCta = null;
  var icUpsell = "", passo = 1, upsellDe = null, emailPedido = "", confirmadoId = "", emailAvisado = "", pilula = null;
  // [PENDENTE] confirmar a validade do Pix na SyncPay. A tela considera 30 minutos.
  var PIX_MIN = 30, CHAVE_PIX = "kit_pix";
  var ENTREGA = { bump1: ["Veja a evolução da criança em gráfico sem montar a planilha.", "1 planilha em Excel"],
    bump2: ["Organize a semana, as sessões e as pendências num lugar só.", "guia curto, 5 modelos em Word e PDF e 1 planilha"],
    bump3: ["Tenha o recado para a família e a escola já começado.", "6 textos em Word e PDF"] };
  var BUMPS = ["bump1", "bump2", "bump3"];
  var CAPAS = { bump1: "bump-1-graficos-v2", bump2: "bump-2-rotina-v2", bump3: "bump-3-comunicacao-v2" };
  var brl = function (v) { return "R$\u00a0" + v.toFixed(2).replace(".", ","); };
  var el = function (s) { return dlg.querySelector(s); };
  var cookie = function (n) { var m = document.cookie.match("(?:^|; )" + n + "=([^;]*)"); return m ? m[1] : ""; };
  // Falha em que não sabemos se o servidor recebeu o pedido. O texto do navegador vem em inglês ("Load failed") e não serve.
  function incerto(msg) { var x = new Error(msg); x.incerto = true; return x; }
  function api(u, corpo) {
    return fetch(u, corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : {})
      .then(function (r) {
        return r.json().catch(function () { throw incerto("Não deu certo agora. Espere um instante e tente de novo."); })
          .then(function (d) { if (!r.ok) throw new Error(d.erro || "Não deu certo agora. Tente de novo."); return d; });
      }, function () { throw incerto("Sem conexão. Confira a internet e tente de novo."); });
  }
  // Só troca o texto se ele mudou. No iPhone, trocar o texto do botão durante o toque faz o toque se perder.
  function texto(alvo, t) { if (alvo && alvo.textContent !== t) alvo.textContent = t; }
  function marco(nome) { if (typeof window.etapa === "function") window.etapa(nome); }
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
  function numeroWhatsApp() {
    var n = String((cfg && cfg.whatsapp) || C.whatsapp || "").trim();
    if (!n || n.indexOf("SEU_VALOR_AQUI") > -1) return "";
    var d = n.replace(/\D/g, "");
    return d.length >= 10 && d.length <= 15 ? d : "";
  }
  function htmlSuporte() {
    var wa = numeroWhatsApp();
    return '<p class="ck__ajuda"><strong>Dúvida?</strong> ' +
      (wa ? '<a class="ck__wa" href="https://wa.me/' + wa + '" target="_blank" rel="noopener">Falar no WhatsApp</a> · ' : "") +
      '<a href="mailto:' + C.emailSuporte + '">' + C.emailSuporte + "</a></p>";
  }
  function htmlPassos(itens) {
    return '<ol class="ck__guia">' + itens.map(function (t, i) {
      return "<li><i>" + (i + 1) + "</i><span>" + t + "</span></li>";
    }).join("") + "</ol>";
  }

  // Clique antes de o servidor responder: guarda a oferta e abre assim que der. Se o servidor falhar, avisa.
  var espera = "", falhou = false;
  function ocupado(sim) { if (ultimoCta) { if (sim) ultimoCta.setAttribute("aria-busy", "true"); else ultimoCta.removeAttribute("aria-busy"); } }
  function indisponivel() { espera = ""; ocupado(false); alert("Não foi possível abrir o pagamento agora. Tente de novo em instantes ou escreva para " + C.emailSuporte + "."); }
  function semServidor() { falhou = true; if (espera) indisponivel(); }
  // Intercepta todos os botões de compra (inclusive das páginas de saída).
  document.addEventListener("click", function (e) {
    var a = e.target.closest("a[data-cta], a[data-oferta]");
    if (!a) return;
    e.preventDefault();
    ultimoCta = a;
    var o = a.getAttribute("data-oferta") || "kit";
    if (cfg) return abrir(o);
    // Se a primeira busca falhou (internet oscilando), o novo toque tenta outra vez.
    falhou = false; espera = o; ocupado(true); buscarConfig();
  }, true);

  var buscando = false;
  function buscarConfig() {
    if (cfg || buscando || falhou) return;
    buscando = true;
    api("/api/config").then(function (d) {
      buscando = false;
      if (!d.ativo) return semServidor();
      cfg = d; montar(); retomar();
      if (espera) { ocupado(false); if (!dlg.open) abrir(espera); espera = ""; }
    }).catch(function () { buscando = false; semServidor(); });
  }
  // Busca a configuração assim que o script roda: o primeiro toque abre o checkout na hora,
  // sem esperar o carregamento do vídeo e das imagens (antes ficava para depois do evento "load").
  buscarConfig();

  function campo(nome, rotulo, extra) {
    return '<label>' + rotulo + '<input name="' + nome + '" ' + (extra || "") + '><small class="ck__e" aria-live="polite"></small></label>';
  }
  function montar() {
    var p = cfg.produtos;
    dlg = document.createElement("dialog");
    dlg.className = "ck";
    dlg.setAttribute("aria-label", "Finalizar a compra");
    dlg.innerHTML =
      '<div class="ck__topo"><ol class="ck__passos" aria-label="Passos da compra">' +
      ["Seu pedido", "Pagamento", "Acesso"].map(function (t, i) { return "<li><i>" + (i + 1) + "</i><span>" + t + "</span></li>"; }).join("") +
      '</ol><button type="button" class="ck__x" aria-label="Fechar">×</button></div>' +
      (cfg.demo ? '<p class="ck__demo">MODO TESTE: nada é cobrado. Não use dados reais de cartão.</p>' : "") +
      '<form novalidate>' +
      // Passo 1: preço, extras, total e dados juntos
      '<div class="ck__corpo" data-passo="1">' +
      '<div class="ck__prod"><img src="assets/capa-painel-mini.webp" alt="" width="240" height="272" decoding="async"><p><strong>Kit ABA</strong>43 documentos e 7 bônus<b class="ck__preco"></b></p></div>' +
      '<p class="ck__n">Passo 1 de 3</p><h2 tabindex="-1">Confira o pedido e diga para onde enviar</h2>' +
      '<fieldset><legend>Quer levar algo junto?</legend><p class="ck__dica">É opcional. Se não quiser, deixe sem marcar.</p>' + BUMPS.map(function (k) {
        return '<label class="ck__bump"><input type="checkbox" name="bumps" value="' + k + '"><img src="assets/' + CAPAS[k] + '.webp" alt="" width="450" height="600" loading="lazy"><span><strong>' + p[k].nome + '</strong>' + ENTREGA[k][0] + " Você recebe: " + ENTREGA[k][1] + ".</span><b>+ " + brl(p[k].valor) + "</b></label>";
      }).join("") + "</fieldset>" +
      campo("nome", "Nome e sobrenome", 'autocomplete="name" autocapitalize="words" enterkeyhint="next"') +
      campo("email", "Seu melhor e-mail", 'type="email" inputmode="email" autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" placeholder="nome@exemplo.com"') +
      '<p class="ck__sug" role="status" hidden></p></div>' +
      // Passo 2: forma de pagar
      '<div class="ck__corpo" data-passo="2" hidden>' +
      '<p class="ck__n">Passo 2 de 3</p><h2 tabindex="-1">' + (cfg.cartao ? "Como você quer pagar?" : "Confira e gere o Pix") + "</h2>" +
      (cfg.cartao ? '<div class="ck__met" role="radiogroup" aria-label="Forma de pagamento"><label><input type="radio" name="metodo" value="pix" checked><span><strong>Pix</strong>Pague no app do seu banco</span></label><label><input type="radio" name="metodo" value="cartao"><span><strong>Cartão</strong>Crédito à vista</span></label></div>' +
        '<div class="ck__card" hidden>' + campo("numero", "Número do cartão", 'inputmode="numeric" autocomplete="cc-number" maxlength="23" placeholder="0000 0000 0000 0000"') +
        '<div class="ck__linha">' + campo("validade", "Validade", 'inputmode="numeric" autocomplete="cc-exp" maxlength="7" placeholder="MM/AA"') + campo("cvv", "CVV (3 ou 4 números)", 'inputmode="numeric" autocomplete="cc-csc" maxlength="4"') + "</div>" +
        campo("titular", "Nome como está no cartão", 'autocomplete="cc-name" autocapitalize="characters"') +
        // A SyncPay exige CPF no cartão (não no Pix).
        campo("cpf", "CPF do comprador (só o cartão pede)", 'inputmode="numeric" maxlength="14" placeholder="000.000.000-00"') + "</div>" : "") +
      '<p class="ck__para"><span>O acesso vai para <b></b></span><button type="button" class="link ck__alterar">Alterar</button></p></div>' +
      '<div class="ck__barra"><details><summary><span>Total <small class="ck__qtd"></small></span><strong class="ck__total"></strong></summary><ul class="ck__resumo"></ul></details>' +
      '<p class="ck__erro" role="alert"></p>' +
      '<button class="btn btn--xl ck__pagar" type="submit"><span></span></button><p class="ck__depois"></p></div>' +
      '<div class="ck__info">' +
      htmlPassos([
        "Informe nome e e-mail",
        cfg.cartao ? "Escolha Pix ou cartão. No Pix, copie o código e cole no app do seu banco" : "Gere o Pix, copie o código e cole no app do seu banco",
        "Receba o acesso no seu e-mail"
      ]) +
      "<p><strong>Garantia:</strong> 7 dias. Se não servir, peça o reembolso.</p>" +
      "<p><strong>Privacidade:</strong> os dados do cartão são enviados direto para a SyncPay e não ficam salvos neste site.</p>" +
      htmlSuporte() +
      '<p><a href="termos.html" target="_blank">Termos de uso</a> · <a href="privacidade.html" target="_blank">Privacidade</a> · Pagamento processado pela SyncPay.</p></div></form>' +
      '<div class="ck__fim" hidden></div>';
    document.body.appendChild(dlg);
    // Atualiza a menção ao processador de pagamento na página.
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), n;
    while ((n = w.nextNode())) if (n.nodeValue.indexOf("Pagamento pela Perfect Pay.") > -1) n.nodeValue = n.nodeValue.replace("Pagamento pela Perfect Pay.", "Pagamento pela SyncPay.");
    el(".ck__x").onclick = function () { dlg.close(); };
    el(".ck__alterar").onclick = function () { irPara(1); el("[name=email]").focus(); };
    el("form").addEventListener("change", atualizar);
    el("form").addEventListener("input", function (e) { marcarErro(e.target, ""); formatar(e.target); if (e.target.name === "email") el(".ck__sug").hidden = true; });
    el("form").addEventListener("submit", enviar);
    dlg.addEventListener("close", function () { guardar({ fechado: !dlg.open }); mostrarPilula(); }); // o aviso chega atrasado: a pessoa pode já ter reaberto
    // Botão "voltar" do celular (oferta.js avisa por aqui): do passo 2 volta ao passo 1 em vez de fechar.
    dlg.addEventListener("ck-voltar", function (e) { if (!el("form").hidden && passo === 2 && !el(".ck__pagar").disabled) { e.preventDefault(); irPara(1); } });
    // Voltou do app do banco: confere na hora, sem esperar a próxima consulta.
    document.addEventListener("visibilitychange", function () { if (!document.hidden && pedido && !confirmadoId) consultar().catch(function () {}); });
  }

  // Marca os passos no topo. feito = passo já concluído.
  function marcarPasso(n) {
    dlg.querySelectorAll(".ck__passos li").forEach(function (li, i) {
      li.className = i + 1 < n ? "feito" : i + 1 === n ? "atual" : "";
      if (i + 1 === n) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
    });
  }
  function aoTopo() {
    var t = dlg.querySelector(".ck__fim:not([hidden]) h2, form:not([hidden]) [data-passo]:not([hidden]) h2");
    if (dlg.open && t) t.focus({ preventScroll: true });
    dlg.scrollTop = 0;
  }
  function irPara(n) {
    passo = n;
    dlg.querySelectorAll("[data-passo]").forEach(function (d) { d.hidden = +d.getAttribute("data-passo") !== n; });
    dlg.setAttribute("data-tela", n);
    marcarPasso(n);
    el(".ck__erro").textContent = "";
    atualizar(); aoTopo();
    // Um toque duplo em "Continuar" não pode acertar o que aparecer no mesmo lugar.
    var f = el("form"); f.classList.add("trocando");
    setTimeout(function () { f.classList.remove("trocando"); }, 400);
  }

  // Número do cartão, validade e CPF se formatam sozinhos (só quando o cursor está no fim, para não atrapalhar correções).
  function formatar(i) {
    var d = i.value.replace(/\D/g, "");
    if (["numero", "validade", "cpf"].indexOf(i.name) === -1 || i.selectionStart !== i.value.length) return;
    var v = i.name === "numero" ? d.replace(/(\d{4})(?=\d)/g, "$1 ")
      : i.name === "validade" ? (d.length > 2 ? d.slice(0, 2) + "/" + d.slice(2, 6) : i.value)
      : d.slice(0, 11).replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3}\.\d{3})(\d)/, "$1.$2").replace(/(\d{3})(\d{1,2})$/, function (m, a, b) { return d.length > 9 ? a + "-" + b : m; });
    if (v !== i.value) i.value = v;
  }
  // Erros comuns de digitação no provedor. O acesso só chega por e-mail, então vale perguntar.
  function sugestao(email) {
    var m = email.match(/^(.+)@([^@]+)$/), d = m && m[2].toLowerCase(), certo = "";
    if (!d) return "";
    if (/^(gmail|gmial|gmai|gmil|gmal|gamil|gnail|gmaill|gemail)\.(com|con|co|cm|om|comm|com\.br)$/.test(d)) certo = "gmail.com";
    else if (/^(hotmail|hotmial|hotmal|hotmai|hotmil|hormail)\.(com|con|co|cm|comm)$/.test(d)) certo = "hotmail.com";
    else if (/^(outlook|outlok|outloo|outllok)\.(com|con|co|cm|comm)$/.test(d)) certo = "outlook.com";
    else if (/^(yahoo|yaho|yahho)\.(com|con|co|cm|comm)$/.test(d)) certo = "yahoo.com";
    return certo && certo !== d ? m[1] + "@" + certo : "";
  }
  function perguntarEmail(campoEmail) {
    var digitado = campoEmail.value.trim(), certo = sugestao(digitado);
    if (!certo || emailAvisado === digitado) return false;
    emailAvisado = digitado;
    var s = el(".ck__sug"), b = document.createElement("button");
    s.textContent = "O e-mail certo é ";
    b.type = "button"; b.className = "link"; b.textContent = certo + "?";
    b.onclick = function () { campoEmail.value = certo; s.hidden = true; irPara(2); };
    s.appendChild(b);
    s.appendChild(document.createTextNode(" Toque nele para corrigir. Se o seu já está certo, toque em continuar de novo."));
    s.hidden = false;
    return true;
  }

  // Pix guardado neste navegador (sem nome nem e-mail).
  function guardado() {
    try {
      var g = JSON.parse(localStorage.getItem(CHAVE_PIX) || "null");
      if (g && g.d && g.d.pix && Date.now() - g.em < PIX_MIN * 60000) return g;
      if (g) localStorage.removeItem(CHAVE_PIX);
    } catch (e) {}
    return null;
  }
  function guardar(muda) {
    var g = guardado();
    if (!g || !pedido || g.d.id !== pedido.id) return;
    try { localStorage.setItem(CHAVE_PIX, JSON.stringify(Object.assign(g, muda))); } catch (e) {}
  }
  function esquecer() { try { localStorage.removeItem(CHAVE_PIX); } catch (e) {} }
  function chavePagar() {
    var id = new URLSearchParams(location.search).get("pagar") || "";
    return /^[0-9a-f-]{36}$/i.test(id) ? id : "";
  }
  function marcarBumps(lista) {
    dlg.querySelectorAll("[name=bumps]").forEach(function (c) { c.checked = (lista || []).indexOf(c.value) > -1; });
  }
  // Link do e-mail: reabre o Pix ou oferece um código novo, sem pedir nome e e-mail de novo.
  function retomarEmail() {
    var id = chavePagar();
    if (!id) return false;
    api("/api/retomar?id=" + encodeURIComponent(id)).then(function (d) {
      oferta = d.oferta || "kit";
      emailPedido = d.email || "";
      if (d.nome) el("[name=nome]").value = d.nome;
      if (d.email) el("[name=email]").value = d.email;
      marcarBumps(d.bumps);
      atualizar();
      if (d.status === "completed") {
        confirmado(d.id, d);
        mostrar();
        return;
      }
      if (d.pix) {
        esperar({ id: d.id, pedidoLocalId: d.pedidoLocalId, status: "pending", valor: d.valor, itens: d.itens, pix: d.pix }, Date.now());
        mostrar();
        consultar().catch(function () {});
        return;
      }
      pedido = { id: d.id, pedidoLocalId: d.pedidoLocalId, valor: d.valor, itens: d.itens };
      el("form").hidden = true; el(".ck__fim").hidden = false;
      dlg.setAttribute("data-tela", "pix"); marcarPasso(2);
      el(".ck__fim").innerHTML = '<h2 tabindex="-1">Este Pix não vale mais</h2><p>Toque abaixo para gerar um código novo. Seus dados e o valor continuam os mesmos.</p>' +
        '<button type="button" class="btn btn--xl"><span>Gerar um novo Pix de ' + brl(d.valor) + "</span></button>" + htmlSuporte();
      el(".ck__fim .btn").onclick = function () {
        var b = el(".ck__fim .btn"); b.disabled = true; b.firstChild.textContent = "Gerando o Pix…";
        api("/api/retomar", { id: d.pedidoLocalId || d.id || id }).then(function (n) {
          if (n.status === "completed") return confirmado(n.id, n);
          esperar({ id: n.id, pedidoLocalId: n.pedidoLocalId, status: "pending", valor: n.valor, itens: n.itens, pix: n.pix });
          aoTopo();
        }).catch(function (x) { b.disabled = false; b.firstChild.textContent = "Gerar um novo Pix de " + brl(d.valor); alert(x.message); });
      };
      mostrar();
    }).catch(function () {});
    return true;
  }
  // A página recarregou (comum ao voltar do banco no navegador do Instagram e do Facebook): reabre o mesmo Pix.
  function retomar() {
    if (retomarEmail()) return;
    var g = guardado(), cta = document.querySelector("a[data-cta], a[data-oferta]");
    if (!g || g.o !== ((cta && cta.getAttribute("data-oferta")) || "kit")) return;
    oferta = g.o; eventoIC = g.ic || ""; upsellDe = g.up || null;
    atualizar(); esperar(g.d, g.em);
    if (g.fechado) mostrarPilula();
    else if (!document.querySelector("dialog[open]")) mostrar();
    consultar().catch(function () {});
  }
  function mostrar() {
    if (pilula) pilula.classList.remove("on");
    guardar({ fechado: false });
    if (!dlg.open) dlg.showModal();
    aoTopo();
  }
  // Checkout fechado com Pix em aberto: uma faixa no rodapé leva de volta ao código.
  function mostrarPilula() {
    if (!pedido || !pedido.pix || dlg.open) { if (pilula) pilula.classList.remove("on"); return; }
    if (!pilula) {
      pilula = document.createElement("button");
      pilula.type = "button"; pilula.className = "ck-volta"; pilula.innerHTML = "<span></span><b></b>";
      pilula.onclick = mostrar;
      document.body.appendChild(pilula);
    }
    var pago = confirmadoId === pedido.id;
    texto(pilula.firstChild, pago ? "Pagamento confirmado" : "Seu Pix está esperando");
    texto(pilula.lastChild, pago ? "Ver como acessar" : "Ver o código");
    pilula.classList.add("on");
  }

  function itens() {
    var l = [oferta];
    dlg.querySelectorAll("[name=bumps]:checked").forEach(function (c) { l.push(c.value); });
    return l;
  }
  function soma() { return itens().reduce(function (s, k) { return s + cfg.produtos[k].valor; }, 0); }
  function cartao() { var r = el("[name=metodo]:checked"); return !!r && r.value === "cartao"; }
  function atualizar() {
    var l = itens();
    texto(el(".ck__total"), brl(soma()));
    texto(el(".ck__qtd"), l.length === 1 ? "(ver item)" : "(ver " + l.length + " itens)");
    el(".ck__resumo").innerHTML = l.map(function (k) {
      var nome = k === "kit" ? 'Kit ABA <s>' + brl(97) + "</s>"
        : (k === "downsell" || k === "saida") ? cfg.produtos[k].nome + ' <s>' + brl(37) + "</s>"
        : cfg.produtos[k].nome;
      return "<li><span>" + nome + "</span><span>" + brl(cfg.produtos[k].valor) + "</span></li>";
    }).join("");
    if (cfg.cartao) el(".ck__card").hidden = !cartao();
    texto(el(".ck__para b"), el("[name=email]").value.trim());
    if (!el(".ck__pagar").disabled) texto(el(".ck__pagar span"), passo === 1 ? "Continuar para o pagamento" : cartao() ? "Pagar " + brl(soma()) + " no cartão" : "Gerar Pix de " + brl(soma()));
    texto(el(".ck__depois"), passo === 1 ? "Nada é cobrado agora. No próximo passo você escolhe " + (cfg.cartao ? "Pix ou cartão." : "e gera o Pix.")
      : cartao() ? "Pagamento único, sem mensalidade." : "Na próxima tela você copia o código e paga no app do seu banco.");
    var base = brl(cfg.produtos[oferta].valor);
    // O preço cheio aparece sempre riscado (kit: R$ 97; saídas: R$ 37, o preço do kit).
    var ancora = oferta === "kit" ? 97 : (oferta === "downsell" || oferta === "saida") ? 37 : 0;
    el(".ck__preco").innerHTML = (ancora ? "De <s>" + brl(ancora) + "</s> por " + base : base) + " · pagamento único";
  }
  function abrir(o) {
    // Fecha o pop-up de saída (quando existe) para ele não reaparecer atrás do checkout.
    var sd = document.getElementById("saida"); if (sd && sd.open) sd.close();
    oferta = o;
    if (el(".ck__fim").hidden || !pedido) { pedido = null; voltarAoFormulario(); }
    if (!eventoIC) {
      eventoIC = "ic-" + Date.now() + "-" + Math.random().toString(36).slice(2, 10);
      px("InitiateCheckout", itens(), soma(), eventoIC);
    }
    mostrar();
    // No computador já dá para digitar. No celular o teclado não sobe sozinho e a pessoa vê a tela inteira.
    if (passo === 1 && !el("form").hidden && matchMedia("(hover: hover) and (pointer: fine)").matches) el("[name=nome]").focus();
  }
  function dadosOk() {
    var f = el("form").elements;
    return f.nome.value.trim().split(/\s+/).length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim());
  }
  // Volta para o ponto em que a pessoa estava: com os dados prontos, direto no pagamento.
  function voltarAoFormulario() {
    clearInterval(timer); clearTimeout(prazoPix);
    el("form").hidden = false; el(".ck__fim").hidden = true;
    irPara(passo === 2 && dadosOk() ? 2 : 1);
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
      [f.nome, f.nome.value.trim().split(/\s+/).length >= 2, f.nome.value.trim() ? "Falta o sobrenome." : "Digite seu nome e sobrenome."],
      [f.email, /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.value.trim()), f.email.value.trim() ? "Confira o e-mail. Exemplo: nome@gmail.com" : "Digite seu e-mail. É nele que o acesso chega."]
    ];
    if (passo === 2 && cartao()) regras.push(
      [f.numero, /^\d{13,19}$/.test(so(f.numero.value)), "Confira o número do cartão."],
      [f.validade, /^(0[1-9]|1[0-2])\s*\/\s*(\d{2}|\d{4})$/.test(f.validade.value.trim()), "Mês e ano, como 08/29."],
      [f.cvv, /^\d{3,4}$/.test(f.cvv.value.trim()), "Confira o CVV."],
      [f.titular, f.titular.value.trim().length > 2, "Digite o nome como está no cartão."],
      [f.cpf, cpfOk(so(f.cpf.value)), "Confira o CPF: são 11 números."]);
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
      .then(function (r) {
        return r.json().then(function (d) { if (!r.ok) throw 0; return d.data.token; })
          .catch(function () { throw new Error("Confira os dados do cartão."); });
      }, function () { throw new Error("Sem conexão. Confira a internet e tente de novo."); });
  }

  function enviar(e) {
    e.preventDefault();
    var f = el("form").elements, botao = el(".ck__pagar"), rotulo = el(".ck__pagar span"), erro = el(".ck__erro"), cobrou = false;
    erro.textContent = "";
    if (botao.disabled || el("form").classList.contains("trocando") || !validar(f)) return;
    if (passo === 1) {
      if (perguntarEmail(f.email)) return;
      marco("checkout-dados-ok");
      if (document.activeElement) document.activeElement.blur(); // recolhe o teclado
      return irPara(2);
    }
    botao.disabled = true;
    rotulo.textContent = cartao() ? "Processando o cartão…" : "Gerando o Pix…";
    var corpo = { nome: f.nome.value, email: f.email.value, cpf: cartao() ? f.cpf.value : "",
      oferta: oferta, bumps: itens().slice(1), metodo: cartao() ? "cartao" : "pix",
      eventoCheckout: eventoIC };
    Object.assign(corpo, rastreio());
    (cartao() ? tokenizar(f).then(function (t) { corpo.cardToken = t; cobrou = true; }) : Promise.resolve())
      .then(function () { return api("/api/pedido", corpo); })
      .then(function (d) {
        botao.disabled = false; atualizar();
        if (d.id) px("AddPaymentInfo", d.itens, d.valor, "api-" + d.id);
        emailPedido = corpo.email.trim(); upsellDe = null;
        esperar(d); aoTopo();
      })
      .catch(function (x) {
        botao.disabled = false; atualizar();
        erro.textContent = cobrou && x.incerto
          ? "A conexão caiu antes da resposta. Veja se a confirmação chegou no seu e-mail antes de pagar de novo." : x.message;
      });
  }

  // em = quando o Pix foi gerado (só vem preenchido ao retomar um Pix guardado).
  function esperar(d, em) {
    pedido = d; confirmadoId = "";
    var fim = el(".ck__fim"), extra = d.itens && d.itens[0] === "upsell";
    el("form").hidden = true; fim.hidden = false;
    dlg.setAttribute("data-tela", "pix"); marcarPasso(2);
    fim.innerHTML = d.pix
      ? '<div class="ck__cab"><div><p class="ck__n">' + (extra ? "Compra extra" : "Passo 2 de 3") + '</p><h2 tabindex="-1">Falta só pagar o Pix</h2></div><p class="ck__valor">' + brl(d.valor) + "</p></div>" +
        '<div class="ck__qrbox"><p>QR Code</p><div class="ck__qr"></div></div>' +
        '<button type="button" class="btn btn--xl ck__copiar"><span>Copiar código Pix</span></button><p class="ck__copiou" role="status"></p>' +
        '<textarea readonly rows="2" aria-label="Código Pix copia e cola"></textarea>' +
        htmlPassos([
          "Toque em Copiar código Pix",
          "Abra o app do banco, escolha Pix Copia e Cola e cole o código",
          "Confira " + brl(d.valor) + ", confirme e volte para esta tela"
        ]) +
        '<p class="ck__st" role="status">Esperando o pagamento. Quando ele cair, esta tela avisa sozinha.</p>' +
        '<p class="ck__chega">' + (extra ? "Seu kit já está pago. Depois deste Pix, a Biblioteca também chega " : "Depois de pagar, o acesso chega ") + "no seu e-mail<b></b>. Olhe também o spam. Pode sair para o banco: o código continua nesta tela.</p>" +
        '<button type="button" class="btn ck__ja"><span>Já paguei</span></button>' +
        htmlSuporte()
      : '<p class="ck__n">Passo 2 de 3</p><h2 tabindex="-1">Estamos confirmando o cartão</h2><p class="ck__st" role="status">Não pague de novo. Esta tela avisa quando for aprovado, e a confirmação também chega no seu e-mail.</p>';
    if (d.pix) {
      if (emailPedido) el(".ck__chega b").textContent = ": " + emailPedido;
      var cod = el("textarea");
      cod.value = d.pix;
      cod.onclick = function () { cod.select(); };
      el(".ck__copiar").onclick = function () { copiar(d.pix, cod); };
      el(".ck__ja").onclick = jaPaguei;
      qr(el(".ck__qr"), d.pix);
      if (!em) {
        em = Date.now();
        try { localStorage.setItem(CHAVE_PIX, JSON.stringify({ d: d, o: oferta, em: em, ic: eventoIC, up: upsellDe })); } catch (e) {}
        marco("checkout-pix-gerado");
      }
    }
    clearInterval(timer); clearTimeout(prazoPix);
    if (cfg.demo) {
      teste(fim, "Simular pagamento (teste)", function () { var ok = function () { confirmado(d.id, { valor: d.valor, itens: d.itens }); }; api("/api/simular", { id: d.id }).then(ok, ok); });
      if (d.pix) teste(fim, "Simular Pix expirado (teste)", function () { expirou(); });
    }
    if (d.id || d.pedidoLocalId) timer = setInterval(function () { consultar().catch(function () {}); }, 5000);
    // Antes de dizer que expirou, confere uma última vez se o pagamento caiu.
    if (d.pix) prazoPix = setTimeout(function () {
      var fimDoPrazo = function () { if (pedido === d && !confirmadoId) expirou(); };
      consultar().then(fimDoPrazo, fimDoPrazo);
    }, Math.max(0, em + PIX_MIN * 60000 - Date.now()));
  }

  // Navegadores dentro do Instagram e do Facebook podem bloquear a cópia moderna: tenta o jeito antigo antes de pedir ajuda.
  function copiar(codigo, cod) {
    var ok = function () {
      texto(el(".ck__copiar span"), "✓ Código copiado");
      el(".ck__copiar").classList.add("ok");
      texto(el(".ck__copiou"), "Agora abra o app do seu banco. Pode sair daqui: o código fica guardado nesta tela.");
      marco("checkout-pix-copiado");
      setTimeout(function () { var b = el(".ck__copiar"); if (b) { b.classList.remove("ok"); texto(b.firstChild, "Copiar de novo"); } }, 4000);
    };
    var antigo = function () {
      cod.focus({ preventScroll: true }); cod.select(); cod.setSelectionRange(0, codigo.length);
      var foi = false;
      try { foi = document.execCommand("copy"); } catch (e) {}
      if (foi) return ok();
      texto(el(".ck__copiou"), "O navegador não deixou copiar sozinho. Segure o dedo no código acima e toque em “Copiar”.");
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(codigo).then(ok, antigo); else antigo();
  }
  function jaPaguei() {
    var b = el(".ck__ja"), aviso = function (t) { if (b.isConnected) { b.disabled = false; texto(b.firstChild, "Já paguei"); texto(el(".ck__st"), t); } };
    b.disabled = true; texto(b.firstChild, "Conferindo…");
    consultar().then(function () { aviso("Ainda não apareceu aqui. Pode levar um minutinho. Não pague de novo: esta tela continua conferindo."); },
      function () { aviso("Não deu para conferir agora. Se você já pagou, não pague de novo: a confirmação chega no seu e-mail."); });
  }
  function teste(onde, texto, acao) {
    var s = document.createElement("button");
    s.type = "button"; s.className = "link"; s.textContent = texto; s.onclick = acao;
    onde.appendChild(s);
  }
  // Depois de um Pix que não deu certo: o extra volta para a tela de compra confirmada, o kit volta para o formulário.
  function refazer() {
    if (upsellDe) return telaConfirmado(upsellDe.id, upsellDe);
    passo = 2; voltarAoFormulario();
  }
  function aviso(titulo, msg, botao) {
    clearInterval(timer); clearTimeout(prazoPix); esquecer(); pedido = null;
    el(".ck__fim").innerHTML = '<h2 tabindex="-1">' + titulo + "</h2><p>" + msg + '</p><button type="button" class="btn btn--xl"><span>' + botao + "</span></button>" + htmlSuporte();
    el(".ck__fim .btn").onclick = refazer;
    mostrarPilula(); aoTopo();
  }
  function expirou() {
    aviso("Este Pix expirou", "Não pague o código antigo. Se você já pagou, não pague outra vez: escreva para " + C.emailSuporte + ".", upsellDe ? "Voltar" : "Gerar um novo Pix");
  }

  function qr(alvo, texto) {
    var desenhar = function () {
      if (!window.qrcode) return;
      var q = window.qrcode(0, "M"); q.addData(texto); q.make();
      alvo.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    };
    if (window.qrcode) return desenhar();
    var s = document.createElement("script");
    s.src = "vendor/qrcode.js";
    s.onload = desenhar;
    document.head.appendChild(s);
  }

  function consultar() {
    var p = pedido;
    if (!p || confirmadoId || (!p.id && !p.pedidoLocalId)) return Promise.resolve();
    return api(p.id ? "/api/status?id=" + p.id : "/api/status?local=" + p.pedidoLocalId).then(function (s) {
      if (pedido !== p || confirmadoId) return; // a tela já mudou enquanto a resposta vinha
      if (s.id && !p.id) p.id = s.id;
      if (s.status === "pending") return;
      if (s.status !== "completed") return aviso("Pagamento não aprovado", "Nada foi entregue. Confira os dados, tente outro cartão ou pague com Pix.", "Tentar de novo");
      confirmado(p.id, s);
    });
  }

  function confirmado(id, s) {
    if (id && confirmadoId === id) return;
    clearInterval(timer); clearTimeout(prazoPix); esquecer();
    confirmadoId = id || "sim";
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
    telaConfirmado(id, s);
    mostrarPilula();
  }
  function telaConfirmado(id, s) {
    var up = s.itens.indexOf("upsell") === -1, u = cfg.produtos.upsell;
    if (!pedido) pedido = { id: id, itens: s.itens };
    confirmadoId = id || "sim";
    dlg.setAttribute("data-tela", "3"); marcarPasso(4);
    el(".ck__fim").innerHTML = '<p class="ck__n">Passo 3 de 3</p><h2 tabindex="-1">Pagamento confirmado</h2>' +
      '<p>O acesso está a caminho do seu e-mail<b class="ck__mail"></b>.</p>' +
      htmlPassos(["Abra o seu e-mail", "Procure a mensagem do Kit ABA. Se não estiver na entrada, olhe o spam", "Toque no link para abrir " + (up ? "o seu painel" : "a Biblioteca")]) +
      '<p class="ck__fine">Não chegou? Escreva para <a href="mailto:' + C.emailSuporte + '">' + C.emailSuporte + "</a></p>" +
      (up ? '<div class="ck__up"><p><strong>Quer os programas já escritos?</strong> ' + u.nome + ": 20 programas, folha de análise de tarefa e checklist, por " + brl(u.valor) +
        '. É uma compra à parte.</p><button type="button" class="btn btn--xl"><span>Sim, gerar Pix de ' + brl(u.valor) + '</span></button><button type="button" class="link">Não, obrigado</button></div>' : "");
    if (emailPedido) el(".ck__mail").textContent = ": " + emailPedido;
    aoTopo();
    var b = el(".ck__up button");
    if (!b) return;
    var erroUp = document.createElement("p");
    erroUp.className = "ck__erro"; erroUp.setAttribute("role", "alert"); b.before(erroUp);
    el(".ck__up .link").onclick = function () { el(".ck__up").remove(); };
    b.onclick = function () {
      b.disabled = true; b.firstChild.textContent = "Gerando o Pix…";
      var ic = "ic-up-" + id;
      if (icUpsell !== ic) { icUpsell = ic; px("InitiateCheckout", ["upsell"], u.valor, ic); }
      var ctx = rastreio();
      ctx.contexto = { paginaId: F.paginaId ? F.paginaId() : "", posicao: "upsell_modal", ctaId: "upsell-modal", paginaEntrada: ctx.atribuicao && ctx.atribuicao.paginaEntrada, paginaPrimeiroToque: ctx.atribuicao && ctx.atribuicao.paginaPrimeiroToque };
      api("/api/pedido", Object.assign({ upsellDe: id, eventoCheckout: ic }, ctx))
        .then(function (d) { if (d.id) px("AddPaymentInfo", d.itens, d.valor, "api-" + d.id); upsellDe = { id: id, valor: s.valor, itens: s.itens }; esperar(d); aoTopo(); })
        .catch(function (x) { b.disabled = false; b.firstChild.textContent = "Tentar de novo"; texto(erroUp, x.message); });
    };
  }
})();
