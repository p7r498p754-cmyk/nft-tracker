// Read-only: does anything expose the SELLER of a lot (username / profile link)?
const KEY = process.env.PORTALS_API_KEY ?? "";
const UA = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const keysOf = (o, p = "") => Object.entries(o ?? {}).flatMap(([k, v]) =>
  v && typeof v === "object" && !Array.isArray(v) ? keysOf(v, p + k + ".") : [`${p}${k}:${Array.isArray(v) ? "array" : typeof v}`]);

console.log("== Portals: every field of a listing action and of /nfts/search result ==");
await sleep(1500);
const res = await fetch("https://portal-market.com/partners/market/actions/?action_types=listing&limit=3&offset=0&sort_by=created_at+desc",
  { headers: { accept: "application/json", authorization: "partners " + KEY } });
const data = await res.json().catch(() => ({}));
const a = (data.actions ?? [])[0];
console.log("status", res.status);
if (a) {
  console.log("action keys:", keysOf({ ...a, nft: undefined }).join(", "));
  console.log("nft keys:", keysOf(a.nft).join(", "));
  const sus = Object.entries(a.nft).filter(([k]) => /owner|seller|user|tg|telegram|username|account|wallet|address/i.test(k));
  console.log("owner-like nft fields:", JSON.stringify(Object.fromEntries(sus.map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 60) : v]))));
  await sleep(1300);
  const s = await (await fetch(`https://portal-market.com/partners/nfts/search?ids=${a.nft.id}&limit=1`, { headers: { accept: "application/json", authorization: "partners " + KEY } })).json().catch(() => ({}));
  console.log("search result keys:", keysOf((s.results ?? [])[0] ?? {}).join(", "));
  const sus2 = Object.entries((s.results ?? [])[0] ?? {}).filter(([k]) => /owner|seller|user|tg|telegram|username|account|wallet|address/i.test(k));
  console.log("owner-like search fields:", JSON.stringify(Object.fromEntries(sus2.map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 60) : v]))));
  const slug = (a.nft.photo_url.match(/gift\/([a-z0-9_]+-\d+)/i) ?? [])[1];
  const camel = a.nft.name.replace(/[^A-Za-z0-9]/g, "") + "-" + a.nft.external_collection_number;
  console.log("\n== Telegram gift page ==", camel);
  const tg = await fetch("https://t.me/nft/" + camel, { headers: UA });
  const html = await tg.text();
  console.log("status", tg.status, "bytes", html.length);
  const metas = [...html.matchAll(/<meta property="og:([a-z:]+)" content="([^"]*)"/g)].map((m) => `${m[1]}=${m[2].slice(0, 160)}`);
  console.log("og meta:", metas.join(" | "));
  const rows = [...html.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => strip(m[1]).slice(0, 120));
  console.log("table rows:", JSON.stringify(rows));
  console.log("links to profiles:", [...new Set([...html.matchAll(/href="(https:\/\/t\.me\/[A-Za-z0-9_]+)"/g)].map((m) => m[1]))].slice(0, 10).join(" "));
  console.log("\n== Fragment gift page owner row ==");
  const fr = await fetch("https://fragment.com/gift/" + (slug ?? camel.toLowerCase()), { headers: UA });
  const fh = await fr.text();
  const i = fh.indexOf(">Owner<");
  console.log("status", fr.status, i >= 0 ? strip(fh.slice(i - 100, i + 700)).slice(0, 300) : "no Owner row");
}
