import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { assinaturaValida } from "../api/webhook.js";

const envOriginal = { ...process.env };

function resetEnv(extra = {}) {
  for (const k of Object.keys(process.env)) if (!(k in envOriginal)) delete process.env[k];
  Object.assign(process.env, envOriginal, extra);
}

function resetMem() {
  globalThis.__kitMem = new Map();
  globalThis.__kitZ = new Map();
  globalThis.__kitL = new Map();
}

function hmac(corpo, segredo, t = Math.floor(Date.now() / 1000)) {
  const v1 = crypto.createHmac("sha256", segredo).update(t + "." + corpo).digest("hex");
  return `t=${t},v1=${v1}`;
}

function jsonReq(url, body, headers = {}) {
  return new Request(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
}

async function lerJson(res) {
  const t = await res.text();
  try { return { status: res.status, body: JSON.parse(t) }; }
  catch { return { status: res.status, body: t }; }
}

describe("rastreamento SyncPay", () => {
  let fetchOriginal, chamadas;
  beforeEach(() => {
    resetMem();
    chamadas = [];
    fetchOriginal = globalThis.fetch;
  });
  afterEach(() => {
    globalThis.fetch = fetchOriginal;
    resetEnv();
    resetMem();
  });

  it("lembrete de Pix agenda 3 envios e cancela quando paga", async () => {
    resetEnv({ SYNCPAY_CLIENT_ID: "x", RESEND_API_KEY: "envio", RESEND_FULL_API_KEY: "total", EMAIL_FROM: "a@b.c" });
    let n = 0;
    globalThis.fetch = async url => { chamadas.push(String(url)); return Response.json({ id: "email-" + (++n) }); };
    const { agendarLembrete, aplicarStatus, gravar } = await import("../api/_lib/core.js");
    const p = { status: "pending", valor: 37, valor_centavos: 3700, cliente: { name: "Ana Teste", email: "ana@exemplo.test" }, linhas: [], itens: ["kit"], pedido_local_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
    await gravar("pedido:lem1", p);
    await agendarLembrete("lem1", p, "codigo-pix");
    assert.equal(chamadas.filter(u => u === "https://api.resend.com/emails").length, 3);
    await aplicarStatus("lem1", "completed", { fonte: "consulta" });
    assert.equal(chamadas.filter(u => u.includes("/cancel")).length, 3);
    chamadas.length = 0;
    await agendarLembrete("lem1", p, "codigo-pix");
    assert.equal(chamadas.length, 0);
  });

  it("retomar devolve o Pix pendente e gera outro quando expirou", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { POST } = await import("../api/pedido.js");
    const { GET, POST: novo } = await import("../api/retomar.js");
    const { gravar, ler } = await import("../api/_lib/store.js");
    const pedido = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "kit", bumps: ["bump1"], metodo: "pix",
      pagina: "https://preview.local/", contexto: { paginaId: "principal", posicao: "cta" }
    })));
    const vivo = await lerJson(await GET(new Request("https://preview.local/api/retomar?id=" + pedido.body.pedidoLocalId)));
    assert.equal(vivo.status, 200);
    assert.equal(vivo.body.pix, pedido.body.pix);
    assert.equal(vivo.body.valor, 47);
    const salvo = await ler("pedido:" + pedido.body.id);
    salvo.pixEm = new Date(Date.now() - 31 * 60000).toISOString();
    salvo.criadoEm = salvo.pixEm;
    await gravar("pedido:" + pedido.body.id, salvo);
    const expirado = await lerJson(await GET(new Request("https://preview.local/api/retomar?id=" + pedido.body.pedidoLocalId)));
    assert.equal(expirado.body.expirado, true);
    assert.equal(expirado.body.pix, null);
    const outro = await lerJson(await novo(jsonReq("https://preview.local/api/retomar", { id: pedido.body.pedidoLocalId })));
    assert.equal(outro.status, 200);
    assert.ok(outro.body.pix);
    assert.notEqual(outro.body.pix, pedido.body.pix);
    assert.equal(outro.body.valor, 47);
  });

  it("assinatura HMAC e timestamp antigo", () => {
    const corpo = '{"ok":true}';
    const segredo = "segredo-teste";
    assert.equal(assinaturaValida(corpo, hmac(corpo, segredo), segredo), true);
    assert.equal(assinaturaValida(corpo, hmac(corpo, "outro"), segredo), false);
    assert.equal(assinaturaValida(corpo, hmac(corpo, segredo, Math.floor(Date.now() / 1000) - 400), segredo), false);
  });

  it("saídas da página estática têm identificação própria", async () => {
    const req = new Request("https://drarafaela.online/api/pedido");
    const { paginaDaUrl } = await import("../api/_lib/rastreio.js");
    assert.equal(paginaDaUrl("https://drarafaela.online/kit-27.html", req).paginaId, "estatica_downsell");
    assert.equal(paginaDaUrl("https://drarafaela.online/kit-19.html", req).paginaId, "estatica_oferta");
  });
  it("página principal, v=2, downsell e oferta", async () => {
    const { paginaDaUrl } = await import("../api/_lib/rastreio.js");
    const req = { headers: { get: () => "drarafaela.online" } };
    process.env.VERCEL_ENV = "production";
    assert.equal(paginaDaUrl("https://drarafaela.online/", req).paginaId, "principal");
    assert.equal(paginaDaUrl("https://drarafaela.online/?v=2", req).paginaId, "principal_v2");
    assert.equal(paginaDaUrl("https://drarafaela.online/downsell.html", req).paginaId, "downsell");
    assert.equal(paginaDaUrl("https://drarafaela.online/oferta.html", req).paginaId, "oferta_saida");
  });

  it("não trunca fbclid; descarta se passar do limite", async () => {
    const { sanitizarUtm } = await import("../api/_lib/rastreio.js");
    const ok = sanitizarUtm({ fbclid: "a".repeat(1000), utm_source: "facebook" });
    assert.equal(ok.utm.fbclid.length, 1000);
    const ruim = sanitizarUtm({ fbclid: "a".repeat(1001) });
    assert.equal(ruim.utm.fbclid, undefined);
    assert.ok(ruim.descartes.includes("fbclid"));
  });

  it("demo: kit + bumps em /?v=2 grava página, itens e total 57", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { POST } = await import("../api/pedido.js");
    const { POST: simular } = await import("../api/simular.js");
    const { GET: status } = await import("../api/status.js");
    const pedido = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "kit", bumps: ["bump1", "bump3"], metodo: "pix",
      utm: { utm_source: "facebook", utm_campaign: "c1", fbclid: "fbclid-teste" },
      pagina: "https://preview.local/?v=2&utm_source=facebook",
      contexto: { paginaId: "principal_v2", posicao: "cta", ctaId: "cta-1", paginaEntrada: "principal_v2" }
    })));
    assert.equal(pedido.status, 200);
    assert.equal(pedido.body.valor, 57);
    assert.deepEqual(pedido.body.itens, ["kit", "bump1", "bump3"]);
    await simular(jsonReq("https://preview.local/api/simular", { id: pedido.body.id }));
    const st = await lerJson(await status(new Request("https://preview.local/api/status?id=" + pedido.body.id)));
    assert.equal(st.body.status, "completed");
    const { ler } = await import("../api/_lib/store.js");
    const salvo = await ler("pedido:" + pedido.body.id);
    assert.equal(salvo.pagina_compra, "principal_v2");
    assert.equal(salvo.linhas.length, 3);
    assert.equal(salvo.linhas[0].valor_centavos, 3700);
    assert.equal(salvo.utm.fbclid, "fbclid-teste");
    const ana = await ler("analitico:" + salvo.pedido_local_id);
    assert.equal(ana.valor_centavos, 5700);
  });

  it("pop-up de saída grava posicao popup_saida; principal sem v", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { POST } = await import("../api/pedido.js");
    const a = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "kit", bumps: [], metodo: "pix",
      pagina: "https://preview.local/", contexto: { paginaId: "principal", posicao: "popup_saida", ctaId: "saidaBtn" }
    })));
    const { ler } = await import("../api/_lib/store.js");
    const p = await ler("pedido:" + a.body.id);
    assert.equal(p.pagina_compra, "principal");
    assert.equal(p.posicao, "popup_saida");
  });

  it("downsell e oferta herdam entrada principal_v2", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { POST } = await import("../api/pedido.js");
    const { ler } = await import("../api/_lib/store.js");
    const d = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "downsell", bumps: [], metodo: "pix",
      utm: { utm_source: "facebook" }, pagina: "https://preview.local/downsell.html",
      contexto: { paginaId: "downsell", posicao: "cta", paginaEntrada: "principal_v2", paginaPrimeiroToque: "principal_v2" }
    })));
    const o = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "bia@exemplo.com", oferta: "saida", bumps: [], metodo: "pix",
      utm: { utm_source: "facebook" }, pagina: "https://preview.local/oferta.html",
      contexto: { paginaId: "oferta_saida", posicao: "cta", paginaEntrada: "principal_v2" }
    })));
    assert.equal((await ler("pedido:" + d.body.id)).pagina_compra, "downsell");
    assert.equal((await ler("pedido:" + d.body.id)).pagina_entrada, "principal_v2");
    assert.equal((await ler("pedido:" + o.body.id)).pagina_compra, "oferta_saida");
    assert.equal((await ler("pedido:" + o.body.id)).utm.utm_source, "facebook");
  });

  it("upsell gera transação separada ligada ao pedido original", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { POST } = await import("../api/pedido.js");
    const { POST: simular } = await import("../api/simular.js");
    const { ler } = await import("../api/_lib/store.js");
    const kit = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "kit", bumps: [], metodo: "pix",
      utm: { utm_source: "facebook" }, pagina: "https://preview.local/?v=2",
      contexto: { paginaId: "principal_v2", posicao: "cta", paginaEntrada: "principal_v2" }
    })));
    await simular(jsonReq("https://preview.local/api/simular", { id: kit.body.id }));
    const up = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      upsellDe: kit.body.id, pagina: "https://preview.local/?v=2",
      contexto: { paginaId: "principal_v2", posicao: "upsell_modal" }
    })));
    assert.equal(up.body.valor, 27);
    const p = await ler("pedido:" + up.body.id);
    const orig = await ler("pedido:" + kit.body.id);
    assert.equal(p.pedido_original_id, orig.pedido_local_id);
    assert.equal(p.posicao, "upsell_modal");
    assert.equal(p.utm.utm_source, "facebook");
    assert.equal(p.pagina_entrada, "principal_v2");
  });

  it("webhook.test, assinatura inválida, JSON inválido e duplicata", async () => {
    resetEnv({ SYNCPAY_WEBHOOK_SECRET: "segredo", CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { POST } = await import("../api/webhook.js");
    const teste = JSON.stringify({ event: "webhook.test", test: true, event_id: "e-teste" });
    const r1 = await POST(new Request("https://x/api/webhook", { method: "POST", headers: { "x-syncpay-signature": hmac(teste, "segredo") }, body: teste }));
    assert.equal(r1.status, 200);
    const r2 = await POST(new Request("https://x/api/webhook", { method: "POST", headers: { "x-syncpay-signature": "t=1,v1=" + "a".repeat(64) }, body: teste }));
    assert.equal(r2.status, 401);
    const ruim = "{";
    const r3 = await POST(new Request("https://x/api/webhook", { method: "POST", headers: { "x-syncpay-signature": hmac(ruim, "segredo") }, body: ruim }));
    assert.equal(r3.status, 400);
  });

  it("webhook antes de salvar, repetido e status fora de ordem", async () => {
    resetEnv({ SYNCPAY_WEBHOOK_SECRET: "segredo", CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { gravar, ler } = await import("../api/_lib/store.js");
    const { POST } = await import("../api/webhook.js");
    const local = "11111111-1111-4111-8111-111111111111";
    const desc = "Kit ABA kit | " + local;
    await gravar("intencao:" + local, {
      status: "pending", metodo: "pix", itens: ["kit"], valor: 37, valor_centavos: 3700, cliente: { name: "Ana Silva", email: "ana@exemplo.com" },
      utm: {}, pedido_local_id: local, descricao: desc, linhas: [{ sku: "kit", nome: "Kit", tipo: "principal", quantidade: 1, valor_centavos: 3700 }],
      pagina_compra: "principal", criadoEm: new Date().toISOString()
    });
    await gravar("desc:" + desc, { pedido_local_id: local });
    const tx = "22222222-2222-4222-8222-222222222222";
    const corpo = JSON.stringify({
      event: "transaction.updated", event_id: "evt-1", occurred_at: "2026-12-30T12:00:00Z",
      transaction: { reference_id: tx, status: "completed", amount: 37, currency: "BRL", description: desc, paid_at: "2026-12-30T12:00:00Z" }
    });
    const headers = { "x-syncpay-signature": hmac(corpo, "segredo") };
    const a = await POST(new Request("https://x/api/webhook", { method: "POST", headers, body: corpo }));
    assert.equal(a.status, 200);
    assert.equal((await ler("pedido:" + tx)).status, "completed");
    const b = await POST(new Request("https://x/api/webhook", { method: "POST", headers, body: corpo }));
    assert.equal((await b.json()).duplicado, true);
    const pend = JSON.stringify({
      event: "transaction.updated", event_id: "evt-0", occurred_at: "2026-12-30T11:00:00Z",
      transaction: { reference_id: tx, status: "pending", amount: 37, currency: "BRL", description: desc }
    });
    await POST(new Request("https://x/api/webhook", { method: "POST", headers: { "x-syncpay-signature": hmac(pend, "segredo") }, body: pend }));
    assert.equal((await ler("pedido:" + tx)).status, "completed");
  });

  it("cartão lê data.transaction_id e não duplica quando vem null", async () => {
    resetEnv({
      SYNCPAY_CLIENT_ID: "id", SYNCPAY_CLIENT_SECRET: "sec", SYNCPAY_WEBHOOK_SECRET: "segredo",
      KV_REST_API_URL: "https://kv.local", KV_REST_API_TOKEN: "tok",
      RESEND_API_KEY: "re", EMAIL_FROM: "a@b.c", LINK_KIT: "https://x/k", LINK_BUMP1: "https://x/1", LINK_BUMP2: "https://x/2", LINK_BUMP3: "https://x/3", LINK_UPSELL: "https://x/u",
      VERCEL_ENV: "preview"
    });
    const kv = new Map();
    let cobrancas = 0;
    globalThis.fetch = async (url, opt = {}) => {
      chamadas.push({ url: String(url), body: opt.body });
      if (String(url) === "https://kv.local") {
        const cmd = JSON.parse(opt.body);
        const [op, k, v] = cmd;
        if (op === "GET") return Response.json({ result: kv.get(k) ?? null });
        if (op === "SET") {
          if (cmd.includes("NX") && kv.has(k)) return Response.json({ result: null });
          kv.set(k, v); return Response.json({ result: "OK" });
        }
        if (op === "DEL") { kv.delete(k); return Response.json({ result: 1 }); }
        if (op === "ZADD") return Response.json({ result: 1 });
        if (op === "ZREVRANGE") return Response.json({ result: [] });
        if (op === "EVAL") return Response.json({ result: 1 });
        if (op === "INCR") return Response.json({ result: 1 });
        if (op === "EXPIRE" || op === "LPUSH" || op === "LTRIM") return Response.json({ result: 1 });
        if (op === "LRANGE") return Response.json({ result: [] });
        return Response.json({ result: null });
      }
      if (String(url).includes("/auth-token")) return Response.json({ access_token: "t", expires_in: 3600 });
      if (String(url).includes("/credit-card")) {
        cobrancas++;
        const n = cobrancas;
        return Response.json({ data: { message: "ok", transaction_id: n === 1 ? "33333333-3333-4333-8333-333333333333" : null } });
      }
      if (String(url).includes("graph.facebook.com") || String(url).includes("resend.com")) return Response.json({ ok: true });
      return Response.json({});
    };
    const { POST } = await import("../api/pedido.js");
    const cpf = "52998224725";
    const um = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", cpf, oferta: "kit", bumps: [], metodo: "cartao", cardToken: "card_token.ok",
      pagina: "https://drarafaela.online/?v=2"
    }, { "x-forwarded-for": "1.1.1.1" })));
    assert.equal(um.body.id, "33333333-3333-4333-8333-333333333333");
    const dois = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana2@exemplo.com", cpf, oferta: "kit", bumps: [], metodo: "cartao", cardToken: "card_token.ok",
      pagina: "https://drarafaela.online/?v=2"
    }, { "x-forwarded-for": "1.1.1.2" })));
    assert.equal(dois.body.id, null);
    assert.ok(dois.body.pedidoLocalId);
    assert.equal(cobrancas, 2);
  });

  it("CAPI usa o mesmo event_id e falha da Meta não impede a venda", async () => {
    resetEnv({
      SYNCPAY_CLIENT_ID: "id", SYNCPAY_CLIENT_SECRET: "sec", SYNCPAY_WEBHOOK_SECRET: "segredo",
      KV_REST_API_URL: "https://kv.local", KV_REST_API_TOKEN: "tok",
      RESEND_API_KEY: "re", EMAIL_FROM: "a@b.c", LINK_KIT: "https://x/k", LINK_BUMP1: "https://x/1", LINK_BUMP2: "https://x/2", LINK_BUMP3: "https://x/3", LINK_UPSELL: "https://x/u",
      META_PIXEL_ID: "2248539882368770", META_CAPI_TOKEN: "meta", META_TEST_CODE: "TEST",
      VERCEL_ENV: "preview"
    });
    const kv = new Map();
    const z = [];
    let metaFalhou = true;
    const eventos = [];
    globalThis.fetch = async (url, opt = {}) => {
      if (String(url) === "https://kv.local") {
        const cmd = JSON.parse(opt.body);
        const op = cmd[0], k = cmd[1];
        if (op === "GET") return Response.json({ result: kv.has(k) ? kv.get(k) : null });
        if (op === "SET") { if (cmd.includes("NX") && kv.has(k)) return Response.json({ result: null }); kv.set(k, cmd[2]); return Response.json({ result: "OK" }); }
        if (op === "DEL") { kv.delete(k); return Response.json({ result: 1 }); }
        if (op === "ZADD") { z.push(cmd[3] || cmd[2]); return Response.json({ result: 1 }); }
        if (op === "ZREVRANGE") return Response.json({ result: [...new Set(z)].reverse() });
        if (op === "EVAL") { kv.delete(cmd[3]); return Response.json({ result: 1 }); }
        if (op === "INCR") { const n = Number(kv.get(k) || 0) + 1; kv.set(k, String(n)); return Response.json({ result: n }); }
        return Response.json({ result: 1 });
      }
      if (String(url).includes("/auth-token")) return Response.json({ access_token: "t", expires_in: 3600 });
      if (String(url).includes("/cash-in")) return Response.json({ identifier: "44444444-4444-4444-8444-444444444444", pix_code: "PIX" });
      if (String(url).includes("graph.facebook.com")) {
        const body = JSON.parse(opt.body);
        eventos.push(body);
        if (metaFalhou && body.data[0].event_name === "Purchase") return new Response("no", { status: 500 });
        return Response.json({ events_received: 1, fbtrace_id: "abc" });
      }
      if (String(url).includes("resend.com")) return Response.json({ id: "mail" });
      return Response.json({});
    };
    const { POST } = await import("../api/pedido.js");
    const { POST: hook } = await import("../api/webhook.js");
    const ped = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "kit", bumps: ["bump1", "bump3"], metodo: "pix",
      pagina: "https://drarafaela.online/?v=2", contexto: { paginaId: "principal_v2", posicao: "cta" }
    })));
    const corpo = JSON.stringify({
      event: "transaction.updated", event_id: "evt-pay", occurred_at: new Date().toISOString(),
      transaction: { reference_id: ped.body.id, status: "completed", amount: 57, currency: "BRL", paid_at: new Date().toISOString(), description: "x" }
    });
    const wh = await hook(new Request("https://x/api/webhook", { method: "POST", headers: { "x-syncpay-signature": hmac(corpo, "segredo") }, body: corpo }));
    assert.equal(wh.status, 200);
    const { ler } = await import("../api/_lib/store.js");
    // store usa KV mock via fetch, mas ler() em core usa store.temStore true
    assert.equal(JSON.parse(kv.get("pedido:" + ped.body.id)).status, "completed");
    assert.equal(JSON.parse(kv.get("pedido:" + ped.body.id)).entregue, true);
    metaFalhou = false;
    const { processarFila } = await import("../api/_lib/core.js");
    await processarFila(10);
    const purchase = eventos.filter(e => e.data[0].event_name === "Purchase");
    assert.ok(purchase.length >= 1);
    assert.equal(purchase.at(-1).data[0].event_id, ped.body.id);
    assert.equal(purchase.at(-1).data[0].custom_data.value, 57);
  });

  it("várias consultas de status não chamam a transação individual", async () => {
    resetEnv({
      SYNCPAY_CLIENT_ID: "id", SYNCPAY_CLIENT_SECRET: "sec", SYNCPAY_WEBHOOK_SECRET: "segredo",
      KV_REST_API_URL: "https://kv.local", KV_REST_API_TOKEN: "tok",
      RESEND_API_KEY: "re", EMAIL_FROM: "a@b.c", LINK_KIT: "https://x/k", LINK_BUMP1: "https://x/1", LINK_BUMP2: "https://x/2", LINK_BUMP3: "https://x/3", LINK_UPSELL: "https://x/u",
      VERCEL_ENV: "preview"
    });
    const kv = new Map();
    let individuais = 0, listas = 0;
    globalThis.fetch = async (url, opt = {}) => {
      if (String(url) === "https://kv.local") {
        const cmd = JSON.parse(opt.body);
        const op = cmd[0], k = cmd[1];
        if (op === "GET") return Response.json({ result: kv.has(k) ? kv.get(k) : null });
        if (op === "SET") { if (cmd.includes("NX") && kv.has(k)) return Response.json({ result: null }); kv.set(k, cmd[2]); return Response.json({ result: "OK" }); }
        if (op === "DEL") { kv.delete(k); return Response.json({ result: 1 }); }
        return Response.json({ result: op === "ZREVRANGE" || op === "LRANGE" ? [] : 1 });
      }
      if (String(url).includes("/auth-token")) return Response.json({ access_token: "t", expires_in: 3600 });
      if (String(url).includes("/v2/transactions?")) { listas++; return Response.json({ data: [], meta: { has_more: false } }); }
      if (/\/v2\/transactions\/[0-9a-f-]{36}$/i.test(String(url))) { individuais++; return Response.json({ data: { transaction: { status: "pending" } } }); }
      return Response.json({});
    };
    const id = "55555555-5555-4555-8555-555555555555";
    kv.set("pedido:" + id, JSON.stringify({ status: "pending", valor: 37, itens: ["kit"], criadoEm: new Date(Date.now() - 20000).toISOString() }));
    const { GET } = await import("../api/status.js");
    for (let i = 0; i < 6; i++) await GET(new Request("https://x/api/status?id=" + id));
    assert.equal(individuais, 0);
    assert.ok(listas <= 1);
  });

  it("relatório sem token retorna 401 e somas fecham", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview", ADMIN_TOKEN: "admin-token" });
    const { POST } = await import("../api/pedido.js");
    const { POST: simular } = await import("../api/simular.js");
    const { GET } = await import("../api/relatorio.js");
    const p = await lerJson(await POST(jsonReq("https://preview.local/api/pedido", {
      nome: "Ana Silva", email: "ana@exemplo.com", oferta: "kit", bumps: ["bump1"], metodo: "pix",
      pagina: "https://preview.local/?v=2", contexto: { paginaId: "principal_v2", posicao: "cta" }
    })));
    await simular(jsonReq("https://preview.local/api/simular", { id: p.body.id }));
    const neg = await GET(new Request("https://x/api/relatorio"));
    assert.equal(neg.status, 401);
    const ok = await lerJson(await GET(new Request("https://x/api/relatorio", { headers: { Authorization: "Bearer admin-token" } })));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.resumo.soma_itens_fecha, true);
    const prod = ok.body.por_produto.reduce((s, x) => s + x.receita_centavos, 0);
    const pag = ok.body.por_pagina_compra.reduce((s, x) => s + x.receita_centavos, 0);
    assert.equal(prod, pag);
  });

  it("reembolso reduz a receita uma única vez", async () => {
    resetEnv({
      SYNCPAY_CLIENT_ID: "id", SYNCPAY_CLIENT_SECRET: "sec", SYNCPAY_WEBHOOK_SECRET: "segredo",
      KV_REST_API_URL: "https://kv.local", KV_REST_API_TOKEN: "tok",
      RESEND_API_KEY: "re", EMAIL_FROM: "a@b.c", LINK_KIT: "https://x/k", LINK_BUMP1: "https://x/1", LINK_BUMP2: "https://x/2", LINK_BUMP3: "https://x/3", LINK_UPSELL: "https://x/u",
      ADMIN_TOKEN: "admin-token", VERCEL_ENV: "preview"
    });
    const kv = new Map();
    const analiticos = [];
    globalThis.fetch = async (url, opt = {}) => {
      if (String(url) === "https://kv.local") {
        const cmd = JSON.parse(opt.body);
        const op = cmd[0], k = cmd[1];
        if (op === "GET") return Response.json({ result: kv.has(k) ? kv.get(k) : null });
        if (op === "SET") { if (cmd.includes("NX") && kv.has(k)) return Response.json({ result: null }); kv.set(k, cmd[2]); return Response.json({ result: "OK" }); }
        if (op === "DEL") { kv.delete(k); return Response.json({ result: 1 }); }
        if (op === "ZADD") { if (k === "analiticos") analiticos.push(cmd[3]); return Response.json({ result: 1 }); }
        if (op === "ZREVRANGE") return Response.json({ result: k === "analiticos" ? [...new Set(analiticos)].reverse() : [] });
        if (op === "EVAL") { kv.delete(cmd[3]); return Response.json({ result: 1 }); }
        return Response.json({ result: op === "LRANGE" ? [] : 1 });
      }
      if (String(url).includes("/auth-token")) return Response.json({ access_token: "t", expires_in: 3600 });
      if (String(url).includes("/refunds/")) return Response.json({ data: { code: "rfd_abcdefghij", status: "completed", amount: "37.00", completed_at: new Date().toISOString(), transaction: { reference_id: "66666666-6666-4666-8666-666666666666" } } });
      if (String(url).includes("resend.com") || String(url).includes("graph.facebook.com")) return Response.json({ events_received: 1 });
      return Response.json({});
    };
    const id = "66666666-6666-4666-8666-666666666666";
    const pedido = {
      status: "completed", ja_foi_pago: true, metodo: "pix", itens: ["kit"], valor: 37, valor_centavos: 3700,
      cliente: { name: "Ana Silva", email: "ana@exemplo.com" }, pedido_local_id: "77777777-7777-4777-8777-777777777777",
      linhas: [{ sku: "kit", nome: "Kit", tipo: "principal", quantidade: 1, valor_centavos: 3700 }],
      pagina_compra: "principal", criadoEm: new Date().toISOString(), pagoEm: new Date().toISOString(), entregue: true, utm: {}
    };
    kv.set("pedido:" + id, JSON.stringify(pedido));
    const { POST } = await import("../api/webhook-reembolso.js");
    const r1 = await POST(jsonReq("https://x/api/webhook-reembolso", { code: "rfd_abcdefghij", transaction_reference_id: id }));
    assert.equal(r1.status, 200);
    const r2 = await POST(jsonReq("https://x/api/webhook-reembolso", { code: "rfd_abcdefghij", transaction_reference_id: id }));
    assert.equal(r2.status, 200);
    const { GET } = await import("../api/relatorio.js");
    const rel = await lerJson(await GET(new Request("https://x/api/relatorio", { headers: { Authorization: "Bearer admin-token" } })));
    assert.equal(rel.body.resumo.pedidos_pagos, 1);
    assert.equal(rel.body.resumo.reembolsos, 1);
    assert.equal(rel.body.resumo.receita_apos_estornos, 0);
  });

  it("pedido antigo continua legível no status", async () => {
    resetEnv({ CHECKOUT_DEMO: "1", VERCEL_ENV: "preview" });
    const { gravar } = await import("../api/_lib/store.js");
    const { GET } = await import("../api/status.js");
    const id = "88888888-8888-4888-8888-888888888888";
    await gravar("pedido:" + id, { status: "pending", valor: 37, itens: ["kit"], cliente: { name: "Ana Silva", email: "ana@exemplo.com" }, criadoEm: new Date().toISOString() });
    const st = await lerJson(await GET(new Request("https://x/api/status?id=" + id)));
    assert.equal(st.body.status, "pending");
    assert.equal(st.body.valor, 37);
  });
});
