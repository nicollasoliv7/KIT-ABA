/* ===== CONFIGURAÇÃO DO FUNIL: edite só este arquivo =====
   Troque cada SEU_VALOR_AQUI pelo valor real. Enquanto um valor for SEU_VALOR_AQUI,
   ele é tratado como "não configurado" e a página continua funcionando sem erro.
   Não coloque senhas nem tokens aqui. */
window.CONFIG_FUNIL = {
  // true = checkout na própria página (SyncPay). false = links da Perfect Pay abaixo (volta imediata).
  checkoutProprio: true,
  checkout: {
    // Link de checkout do kit na Perfect Pay (Links para divulgação), COM ?upsell=true no fim.
    // Exemplo do formato: https://go.perfectpay.com.br/PPUXXXXXXXX?upsell=true
    kit: "https://go.perfectpay.com.br/PPU38CQIMLP?upsell=true&split=1",
    // Links de checkout próprios de cada bump. Hoje não são usados: na Perfect Pay os bumps
    // aparecem dentro do checkout do kit. Ficam aqui caso um dia sejam vendidos à parte.
    bump1: "SEU_VALOR_AQUI", // Planilhas de gráficos e acompanhamento, R$ 9
    bump2: "SEU_VALOR_AQUI", // Organização da rotina do terapeuta, R$ 7
    bump3: "SEU_VALOR_AQUI", // Textos prontos para família e escola, R$ 12
    // Links reserva das páginas de saída (downsell R$ 27 e última condição R$ 19).
    // ATENÇÃO: os links da Perfect Pay abaixo ainda cobram os preços antigos. Atualize antes de publicar.
    downsell: "SEU_VALOR_AQUI",
    saida: "https://go.perfectpay.com.br/PPU38CQINFK?upsell=true&split=1",
    // Checkout da Biblioteca de Programas de Ensino (R$ 27). Só é usado se o upsell de um clique
    // não estiver disponível (ex.: para quem pagou com Pix). Deixe SEU_VALOR_AQUI se não for usar.
    upsell: "https://go.perfectpay.com.br/PPU38CQIMM2?split=1"
  },
  // Botão "Sim" do upsell: cole aqui o link/ação de compra com um clique que a Perfect Pay indicar
  // para a página de upsell. Se ficar SEU_VALOR_AQUI, o botão usa checkout.upsell (se preenchido).
  upsellAceite: "SEU_VALOR_AQUI",
  upsellRecusa: "obrigado.html",

  pixelMetaId: "2248539882368770", // ID do pixel da Meta. Para desligar, deixe "" ou SEU_VALOR_AQUI
  // Purchase na obrigado.html. Deixe true se o pixel NÃO estiver configurado dentro da Perfect Pay.
  // Se o mesmo pixel estiver na Perfect Pay, ela já envia Purchase: use false para não contar duas vezes.
  pixelPurchaseNaPagina: false,

  dominio: "https://drarafaela.online",         // ex.: https://www.seusite.com.br
  emailSuporte: "kit.aba@usako.net", // ex.: contato@seusite.com.br

  precos: { kit: 37, downsell: 27, saida: 19, bump1: 10, bump2: 10, bump3: 10, upsell: 27 },
  // false = esconde o vídeo (o atual fala em R$ 17). Volte para true ao trocar pela nova VSL.
  vslAtualizada: false,
  produto: "Kit de Documentos para Terapia ABA"
};
