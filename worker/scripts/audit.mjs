// Prints the Worker's self-check (read-only), then cross-checks its numbers against independent public sources.
import { createHash } from "node:crypto";
const token = process.env.TELEGRAM_BOT_TOKEN;
const info = await (await fetch(`https://api.telegram.org/bot${token}/getWebhookInfo`)).json();
console.log("webhook pending:", info.result?.pending_update_count, "last error:", info.result?.last_error_message ?? "нет");
const base = String(info.result?.url ?? "").replace(/\/$/, "");
const res = await fetch(base + "/api/audit", { headers: { "x-ingest-secret": createHash("sha256").update("ingest:" + token).digest("hex") } });
console.log("audit", res.status);
const text = await res.text();
console.log(text);

// ---- cross-check ----
let a = null; try { a = JSON.parse(text); } catch { process.exit(0); }
const out = [];
const cmp = (what, ours, ref, tol = 2) => {
  if (!(ours > 0) || !(ref > 0)) { out.push(`?  ${what}: бот=${ours ?? "нет"} эталон=${ref ?? "нет"}`); return; }
  const d = (ours / ref - 1) * 100;
  out.push(`${Math.abs(d) <= tol ? "OK" : "!!"} ${what}: бот=${+ours.toPrecision(6)} эталон=${+ref.toPrecision(6)} расхождение=${d.toFixed(2)}%`);
};
const get = async (u) => { try { const r = await fetch(u, { headers: { accept: "application/json" } }); return r.ok ? await r.json() : null; } catch { return null; } };
const p = a.rates_tab?.prices ?? {};
const cbr = await get("https://www.cbr-xml-daily.ru/daily_json.js");
cmp("USD→RUB (ЦБ)", p.usd_rub, cbr?.Valute?.USD?.Value, 0.01);
const ids = { BTC: "bitcoin", ETH: "ethereum", BNB: "binancecoin", XRP: "ripple", SOL: "solana", TRX: "tron", DOGE: "dogecoin", ADA: "cardano", TON: "the-open-network", LTC: "litecoin", NOT: "notcoin" };
const cg = await get(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(ids).join(",")}&vs_currencies=usd`);
for (const [sym, id] of Object.entries(ids)) cmp(`${sym} в $ (CoinGecko)`, p.coins?.[sym], cg?.[id]?.usd);
cmp("BTC последняя точка графика 7д vs текущая цена", a.rates_tab?.chart?.last_usd, cg?.bitcoin?.usd, 3);
const r = a.rates ?? {};
cmp("GRAM₽ (StarPrice) vs TON$×USD₽", r.gram_rub, cg?.["the-open-network"]?.usd * cbr?.Valute?.USD?.Value, 5);
console.log("\n==== СВЕРКА С НЕЗАВИСИМЫМИ ИСТОЧНИКАМИ ====\n" + out.join("\n"));
