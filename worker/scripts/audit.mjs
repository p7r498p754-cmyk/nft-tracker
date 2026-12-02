// Prints the Worker's self-check (read-only).
import { createHash } from "node:crypto";
const token = process.env.TELEGRAM_BOT_TOKEN;
const info = await (await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`)).json();
console.log("webhook pending:", info.result?.pending_update_count, "last error:", info.result?.last_error_message ?? "нет");
const base = String(info.result?.url ?? "").replace(/\/$/, "");
const res = await fetch(base + "/api/audit", { headers: { "x-ingest-secret": createHash("sha256").update("ingest:" + token).digest("hex") } });
console.log("audit", res.status);
console.log(await res.text());
