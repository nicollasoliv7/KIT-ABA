import { json, demo, pronto, PRODUTOS, SYNC } from "./_lib/core.js";
export function GET() {
  const chave = process.env.SYNCPAY_PUBLIC_KEY || "";
  return json({
    ativo: pronto(), demo: demo(),
    cartao: demo() || !!chave, chavePublica: chave, tokenUrl: SYNC + "/api/public/v1/card-tokens",
    produtos: Object.fromEntries(Object.entries(PRODUTOS).map(([k, v]) => [k, { nome: v.nome, valor: v.valor }]))
  });
}
