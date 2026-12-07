import app from "./index.js";
import {ensureSchema} from "./db.js";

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
    const result = {at:event.scheduledTime, page:page.status, html:html.includes("<html"),
      page_ms:elapsed, unsigned:denied.status, webhook:webhook.status};
    await env.DB.prepare("INSERT OR REPLACE INTO kv(k,v) VALUES ('private_probe',?)")
      .bind(JSON.stringify(result)).run();
    if (!result.html || result.page !== 200 || result.unsigned !== 401 || result.webhook !== 403)
      throw new Error("Private smoke check failed");
  }
};
