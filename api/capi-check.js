// TEMPORÁRIO: confere o token da API de Conversões sem registrar evento (data antiga é recusada pela Meta).
import crypto from "node:crypto";
import { json } from "./_lib/core.js";
export async function GET(req) {
  const k = req.headers.get("x-check") || "";
  if (crypto.createHash("sha256").update(k).digest("hex") !== "19b5956a3ac2a65d1a1304951f9905c39fac55a79a1c687456cb954df6f98807") return json({ erro: "não encontrado" }, 404);
  const { META_CAPI_TOKEN: t, META_PIXEL_ID: id, META_API_VERSION: v } = process.env;
  if (!t || !id) return json({ token: !!t, pixel: !!id });
  const r = await fetch(`https://graph.facebook.com/${v || "v23.0"}/${id}/events`, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ access_token: t, data: [{ event_name: "PageView", event_time: Math.floor(Date.now() / 1000) - 30 * 86400, action_source: "website", event_source_url: "https://drarafaela.online/", user_data: { client_user_agent: "check" } }] }) });
  const e = (await r.json().catch(() => ({}))).error || {};
  return json({ pixelCerto: id === "2248539882368770", http: r.status, tipo: e.type, codigo: e.code, sub: e.error_subcode, titulo: e.error_user_title, mensagem: String(e.message || "").split(t).join("***") });
}
