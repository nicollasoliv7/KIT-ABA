/* ===== CONFIGURAÇÃO DO FUNIL: edite só este arquivo =====
   Troque cada SEU_VALOR_AQUI pelo valor real. Enquanto um valor for SEU_VALOR_AQUI,
   ele é tratado como "não configurado" e a página continua funcionando sem erro.
   Não coloque senhas nem tokens aqui. */
window.CONFIG_FUNIL = {
  // Checkout na própria página (SyncPay). É o único meio de pagamento do site.
  checkoutProprio: true,
  // Links externos de checkout: não usados (a Perfect Pay foi desativada no site em 29/12).
  checkout: {
    kit: "SEU_VALOR_AQUI",
    downsell: "SEU_VALOR_AQUI",
    saida: "SEU_VALOR_AQUI",
    upsell: "SEU_VALOR_AQUI"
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
  // WhatsApp de suporte no checkout e na tela do Pix. Só números, com DDI (ex.: 5511999999999).
  // Enquanto for SEU_VALOR_AQUI, o link não aparece. Também pode vir de WHATSAPP_SUPORTE no servidor.
  whatsapp: "SEU_VALOR_AQUI",

  precos: { kit: 37, downsell: 27, saida: 19, bump1: 10, bump2: 10, bump3: 10, upsell: 27 },
  // false = esconde o vídeo.
  vslAtualizada: true,
  produto: "Painel e Documentos para Terapia ABA"
};
