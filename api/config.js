import { json, demo, pronto, PRODUTOS, SYNC } from "./_lib/core.js";
export function GET() {
  // Chave pública (pode ficar no código): só funciona no domínio liberado na SyncPay.
  const chave = process.env.SYNCPAY_PUBLIC_KEY || "pk_live_bpzJlp6c4N9ukioVPm87kmSveZOxa6sJ";
  return json({
    ativo: pronto(), demo: demo(), vbmapp: demo() || !!process.env.LINK_VBMAPP,
    cartao: demo() || !!chave, chavePublica: chave, tokenUrl: SYNC + "/api/public/v1/card-tokens",
    produtos: Object.fromEntries(Object.entries(PRODUTOS).map(([k, v]) => [k, { nome: v.nome, valor: v.valor }]))
  });
}
