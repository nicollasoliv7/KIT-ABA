import { ler, zrange } from "./store.js";
import { reais } from "./rastreio.js";
import { saudeIntegracao, PRODUTOS } from "./core.js";

function diaSP(iso) {
  if (!iso) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));
}

function csvSafe(v) {
  let s = String(v ?? "");
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export async function carregarAnaliticos() {
  const ids = await zrange("analiticos", 5000);
  const out = [];
  for (const id of ids) {
    const a = await ler("analitico:" + id);
    if (a) out.push(a);
  }
  return out;
}

function noPeriodo(a, de, ate) {
  const d = diaSP(a.pagoEm || a.criadoEm);
  if (de && d < de) return false;
  if (ate && d > ate) return false;
  return true;
}

function passa(a, f) {
  if (f.pagina_compra && a.pagina_compra !== f.pagina_compra) return false;
  if (f.pagina_entrada && a.pagina_entrada !== f.pagina_entrada) return false;
  if (f.produto && !(a.itens || []).includes(f.produto) && !(a.linhas || []).some(l => l.sku === f.produto)) return false;
  if (f.metodo && a.metodo !== f.metodo) return false;
  if (f.status && a.status !== f.status) return false;
  if (f.utm_source && (a.utm?.utm_source || "") !== f.utm_source) return false;
  if (f.utm_campaign && (a.utm?.utm_campaign || "") !== f.utm_campaign) return false;
  return noPeriodo(a, f.de, f.ate);
}

function pago(a) { return !!a.ja_foi_pago || a.status === "completed" || !!a.pagoEm; }

export async function montarRelatorio(filtros = {}) {
  const todos = (await carregarAnaliticos()).filter(a => passa(a, filtros));
  const criados = todos.length;
  const pagos = todos.filter(pago);
  const receitaBruta = pagos.reduce((s, a) => s + (a.valor_centavos || 0), 0);
  const receitaLiquida = pagos.reduce((s, a) => s + (a.valor_liquido_centavos || 0), 0);
  const reembolsos = pagos.filter(a => a.status === "refunded" || (a.valor_reembolsado_centavos || 0) > 0);
  const chargebacks = pagos.filter(a => a.chargeback || a.status === "chargeback");
  const med = todos.filter(a => a.med || a.status === "med");
  const valorReemb = reembolsos.reduce((s, a) => s + (a.valor_reembolsado_centavos || a.valor_centavos || 0), 0);
  const valorCharge = chargebacks.reduce((s, a) => {
    if (a.status === "refunded" || (a.valor_reembolsado_centavos || 0) > 0) return s;
    return s + (a.valor_centavos || 0);
  }, 0);

  const porProduto = {};
  for (const sku of Object.keys(PRODUTOS)) porProduto[sku] = { sku, quantidade: 0, receita_centavos: 0, adesao: null };
  let somaItens = 0;
  for (const a of pagos) {
    for (const l of a.linhas || []) {
      if (!porProduto[l.sku]) porProduto[l.sku] = { sku: l.sku, quantidade: 0, receita_centavos: 0 };
      porProduto[l.sku].quantidade += l.quantidade || 1;
      porProduto[l.sku].receita_centavos += l.valor_centavos || 0;
      somaItens += l.valor_centavos || 0;
    }
  }
  const elegiveis = pagos.filter(a => !(a.itens || []).includes("upsell") && a.posicao !== "upsell_modal");
  for (const sku of ["bump1", "bump2", "bump3"]) {
    const n = elegiveis.filter(a => (a.itens || []).includes(sku)).length;
    porProduto[sku].adesao = elegiveis.length ? n / elegiveis.length : 0;
  }

  const agrupar = (chave) => {
    const m = {};
    for (const a of pagos) {
      const k = a[chave] || "desconhecida";
      if (!m[k]) m[k] = { chave: k, pedidos: 0, receita_centavos: 0 };
      m[k].pedidos++;
      m[k].receita_centavos += a.valor_centavos || 0;
    }
    return Object.values(m);
  };

  const matriz = [];
  for (const a of pagos) {
    for (const l of a.linhas || []) {
      matriz.push({ produto: l.sku, pagina: a.pagina_compra || "desconhecida", quantidade: l.quantidade || 1, receita_centavos: l.valor_centavos || 0 });
    }
  }
  const matrizAgg = {};
  for (const r of matriz) {
    const k = r.produto + "|" + r.pagina;
    if (!matrizAgg[k]) matrizAgg[k] = { produto: r.produto, pagina: r.pagina, quantidade: 0, receita_centavos: 0 };
    matrizAgg[k].quantidade += r.quantidade;
    matrizAgg[k].receita_centavos += r.receita_centavos;
  }

  const campanha = {};
  for (const a of pagos) {
    const u = a.utm || {};
    const k = [u.utm_source || "(sem UTM)", u.utm_medium || "", u.utm_campaign || "", u.utm_content || "", u.utm_term || ""].join("|");
    if (!campanha[k]) campanha[k] = { utm_source: u.utm_source || "(sem UTM)", utm_medium: u.utm_medium || "", utm_campaign: u.utm_campaign || "", utm_content: u.utm_content || "", utm_term: u.utm_term || "", pedidos: 0, receita_centavos: 0 };
    campanha[k].pedidos++;
    campanha[k].receita_centavos += a.valor_centavos || 0;
  }

  const porDia = {}, porMetodo = {};
  for (const a of pagos) {
    const d = diaSP(a.pagoEm || a.criadoEm);
    if (!porDia[d]) porDia[d] = { dia: d, pedidos: 0, receita_centavos: 0 };
    porDia[d].pedidos++; porDia[d].receita_centavos += a.valor_centavos || 0;
    const m = a.metodo || "pix";
    if (!porMetodo[m]) porMetodo[m] = { metodo: m, pedidos: 0, receita_centavos: 0 };
    porMetodo[m].pedidos++; porMetodo[m].receita_centavos += a.valor_centavos || 0;
  }

  return {
    resumo: {
      pedidos_criados: criados,
      pedidos_pagos: pagos.length,
      receita_bruta: reais(receitaBruta),
      receita_liquida: reais(receitaLiquida),
      ticket_medio: pagos.length ? reais(Math.round(receitaBruta / pagos.length)) : 0,
      reembolsos: reembolsos.length,
      chargebacks: chargebacks.length,
      med_aberto: med.length,
      receita_apos_estornos: reais(receitaBruta - valorReemb - valorCharge),
      taxa_pagamento: criados ? pagos.length / criados : 0,
      soma_itens: reais(somaItens),
      soma_itens_fecha: somaItens === receitaBruta
    },
    por_produto: Object.values(porProduto),
    por_pagina_compra: agrupar("pagina_compra"),
    por_pagina_entrada: agrupar("pagina_entrada"),
    matriz: Object.values(matrizAgg),
    por_campanha: Object.values(campanha),
    por_dia: Object.values(porDia).sort((a, b) => a.dia.localeCompare(b.dia)),
    por_metodo: Object.values(porMetodo),
    saude: await saudeIntegracao(),
    pedidos: todos.map(a => ({
      pedido_local_id: a.pedido_local_id, syncpay_id: a.syncpay_id, pedido_original_id: a.pedido_original_id,
      status: a.status, metodo: a.metodo, valor: reais(a.valor_centavos), pagina_compra: a.pagina_compra,
      pagina_entrada: a.pagina_entrada, posicao: a.posicao, itens: a.itens, utm: a.utm, pagoEm: a.pagoEm, criadoEm: a.criadoEm
    }))
  };
}

export function relatorioCsv(rel) {
  const linhas = [["pedido_local_id", "syncpay_id", "status", "metodo", "valor", "pagina_compra", "pagina_entrada", "posicao", "itens", "utm_source", "utm_campaign", "pagoEm"]];
  for (const p of rel.pedidos) {
    linhas.push([p.pedido_local_id, p.syncpay_id, p.status, p.metodo, p.valor, p.pagina_compra, p.pagina_entrada, p.posicao, (p.itens || []).join("+"), p.utm?.utm_source || "", p.utm?.utm_campaign || "", p.pagoEm || ""]);
  }
  return linhas.map(r => r.map(csvSafe).join(",")).join("\n");
}
