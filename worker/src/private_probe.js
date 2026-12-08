import app from "./index.js";
import {ensureSchema} from "./db.js";

async function signedRequest(token) {
  const bytes = text => new TextEncoder().encode(text);
  async function sign(key, message) {
    const secret = await crypto.subtle.importKey("raw", key, {name:"HMAC",hash:"SHA-256"}, false, ["sign"]);
    return crypto.subtle.sign("HMAC", secret, bytes(message));
  }
  const fields = new URLSearchParams({auth_date:String(Math.floor(Date.now()/1000)), user:'{"id":101}'});
  const key = await sign(bytes("WebAppData"), token);
  const signature = await sign(key, Array.from(fields, pair => pair.join("=")).join("\n"));
  fields.set("hash", Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2,"0")).join(""));
  return path => new Request("https://internal"+path, {headers:{"x-init-data":fields.toString()}});
}

// Only the scheduler can exercise this isolated copy. No outgoing bot calls.
export default {
  fetch() { return new Response(null, {status:404}); },
  async scheduled(event, env) {
    await ensureSchema(env);
    const request = path => new Request("https://internal" + path);
    const start = Date.now();
    const page = await app.fetch(request("/app"), env);
    const html = await page.text();
    const elapsed = Date.now() - start;
    const denied = await app.fetch(request("/api/nft/list"), env);
    const webhook = await app.fetch(new Request("https://internal/", {method:"POST"}), env);
    const isolated = {DB:env.DB, TELEGRAM_BOT_TOKEN:crypto.randomUUID()};
    const signed = await signedRequest(isolated.TELEGRAM_BOT_TOKEN);
    const status = await app.fetch(signed("/api/nft/status"), isolated);
    const free = status.ok && (await status.json()).premium === false;
    const restricted = {};
    for (const path of ["deal","deal/options","nft/list"]) {
      restricted[path] = (await app.fetch(signed("/api/"+path), isolated)).status;
    }
    const result = {free, restricted, at:event.scheduledTime, page:page.status, html:html.includes("<html"),
      page_ms:elapsed, unsigned:denied.status, webhook:webhook.status};
    await env.DB.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES ('private_probe',?)")
      .bind(JSON.stringify(result)).run();
    if (!free || Object.values(restricted).some(code => code !== 403) || !result.html || result.page !== 200 || result.unsigned !== 401 || result.webhook !== 403)
      throw new Error("Private smoke check failed");
  }
};

