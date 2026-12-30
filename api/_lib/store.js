// Banco de pedidos (Upstash/Vercel KV por REST; memória só no modo teste).
const env = process.env;
const mem = () => globalThis.__kitMem || (globalThis.__kitMem = new Map());
const memZ = () => globalThis.__kitZ || (globalThis.__kitZ = new Map());
const memL = () => globalThis.__kitL || (globalThis.__kitL = new Map());
export const temStore = () => !!(env.KV_REST_API_URL && env.KV_REST_API_TOKEN);
export const DIAS_90 = 90 * 86400;
export const DIAS_30 = 30 * 86400;

async function redis(cmd) {
  const r = await fetch(env.KV_REST_API_URL, {
    method: "POST",
    headers: { Authorization: "Bearer " + env.KV_REST_API_TOKEN },
    body: JSON.stringify(cmd)
  });
  if (!r.ok) throw new Error("banco " + r.status);
  return (await r.json()).result;
}

export async function ler(k) {
  const v = temStore() ? await redis(["GET", k]) : mem().get(k);
  return v ? JSON.parse(v) : null;
}
export async function gravar(k, v, ttl = DIAS_90) {
  if (temStore()) await redis(["SET", k, JSON.stringify(v), "EX", ttl]);
  else mem().set(k, JSON.stringify(v));
}
export async function apagar(k) {
  if (temStore()) await redis(["DEL", k]);
  else { mem().delete(k); memZ().delete(k); memL().delete(k); }
}
export async function travar(k, ttl) {
  if (temStore()) return (await redis(["SET", k, "1", "NX", "EX", ttl])) === "OK";
  if (mem().has(k)) return false;
  mem().set(k, "1");
  return true;
}
export async function travarDono(k, dono, ttl) {
  if (temStore()) return (await redis(["SET", k, dono, "NX", "EX", ttl])) === "OK";
  if (mem().has(k)) return false;
  mem().set(k, dono);
  return true;
}
export async function soltarDono(k, dono) {
  if (temStore()) {
    await redis(["EVAL", "if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end", 1, k, dono]);
    return;
  }
  if (mem().get(k) === dono) mem().delete(k);
}
export async function incr(k, ttl) {
  if (temStore()) {
    const n = await redis(["INCR", k]);
    if (n === 1 && ttl) await redis(["EXPIRE", k, ttl]);
    return n;
  }
  const n = Number(mem().get(k) || 0) + 1;
  mem().set(k, String(n));
  return n;
}
export async function indexar(id) {
  if (temStore()) await redis(["ZADD", "pedidos", Date.now(), id]);
  else {
    const z = memZ().get("pedidos") || [];
    memZ().set("pedidos", z.filter(x => x.id !== id).concat([{ id, s: Date.now() }]));
  }
}
export async function ultimos(n) {
  if (temStore()) return redis(["ZREVRANGE", "pedidos", 0, n - 1]);
  return (memZ().get("pedidos") || []).slice().sort((a, b) => b.s - a.s).slice(0, n).map(x => x.id);
}
export async function zadd(chave, score, id) {
  if (temStore()) await redis(["ZADD", chave, score, id]);
  else {
    const z = memZ().get(chave) || [];
    memZ().set(chave, z.filter(x => x.id !== id).concat([{ id, s: score }]));
  }
}
export async function zrange(chave, n = 500) {
  if (temStore()) return redis(["ZREVRANGE", chave, 0, n - 1]);
  return (memZ().get(chave) || []).slice().sort((a, b) => b.s - a.s).slice(0, n).map(x => x.id);
}
export async function lpush(chave, valor, teto = 500) {
  if (temStore()) {
    await redis(["LPUSH", chave, JSON.stringify(valor)]);
    await redis(["LTRIM", chave, 0, teto - 1]);
    return;
  }
  const l = memL().get(chave) || [];
  l.unshift(valor);
  memL().set(chave, l.slice(0, teto));
}
export async function lrange(chave, n = 200) {
  if (temStore()) {
    const rows = await redis(["LRANGE", chave, 0, n - 1]) || [];
    return rows.map(v => { try { return JSON.parse(v); } catch { return v; } });
  }
  return (memL().get(chave) || []).slice(0, n);
}
export async function comTrava(chave, fn, ttl = 15) {
  const dono = globalThis.crypto.randomUUID();
  for (let i = 0; i < 20; i++) {
    if (await travarDono(chave, dono, ttl)) {
      try { return await fn(); }
      finally { await soltarDono(chave, dono); }
    }
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error("trava ocupada");
}
