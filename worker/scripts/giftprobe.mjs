// Read-only probe: what do the public Telegram gift page and the Portals partner API return for ONE gift? Prints structure, no secrets.
const arg = process.argv[2] || "PlushPepe-727";
const show = (s, n = 1800) => console.log(String(s).slice(0, n));
const res = await fetch(`https://t.me/nft/${arg}`, { headers: { "user-agent": "Mozilla/5.0" } });
const html = await res.text();
console.log("t.me status", res.status, "bytes", html.length);
for (const m of html.matchAll(/<meta property="og:[^>]+>/g)) show(m[0], 300);
const table = html.match(/<table[\s\S]*?<\/table>/);
console.log("--- table"); show(table?.[0] ?? "no table", 2500);
console.log("--- media tags");
for (const m of html.matchAll(/<(tgs-player|video|source|img|picture)[^>]*>/g)) show(m[0], 300);
console.log("--- scripts with gift data");
for (const m of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)) if (/gift|nft/i.test(m[1])) show(m[1], 600);
const { parseTelegramPage } = await import("../src/portfolio.js");
const { parseAttributes } = await import("../src/fragment.js");
console.log("PARSED t.me page:", JSON.stringify(parseTelegramPage(html)));
const slug = arg.replace(/-(\d+)$/, (m) => m).toLowerCase().replace(/[^a-z0-9-]/g, "");
for (const u of ["https://fragment.com/gift/" + slug, "https://nft.fragment.com/gift/" + slug + ".medium.jpg", "https://nft.fragment.com/gift/" + slug + ".lottie.json"]) {
  const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only)" } });
  const t = u.endsWith("/" + slug) ? await r.text() : "";
  console.log("GET", u.replace(slug, "<slug>"), "->", r.status, u.endsWith("/" + slug) ? "parsed: " + JSON.stringify(parseAttributes(t)) : "");
}
const key = process.env.PORTALS_API_KEY;
if (key) {
  const [name, number] = [arg.replace(/-\d+$/, ""), arg.match(/-(\d+)$/)?.[1]];
  const base = "https://portal-market.com/partners";
  const tryGet = async (path, params) => {
    const u = new URL(base + path); for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
    const r = await fetch(u, { headers: { accept: "application/json", authorization: "partners " + key } }); const t = await r.text();
    console.log("portals", path, JSON.stringify(params), "->", r.status, t.length); try { const j = JSON.parse(t); console.log("keys", Object.keys(j), JSON.stringify(j.results?.[0] ?? j).slice(0, 900)); } catch { show(t, 200); }
  };
  await tryGet("/nfts/search", { limit: 2, offset: 0 });
  await tryGet("/nfts/search", { limit: 2, filter_by_collections: name });
  await tryGet("/nfts/search", { limit: 2, collections: name });
  await tryGet("/nfts/search", { limit: 2, external_collection_number: number });
  await tryGet("/nfts/search", { limit: 2, name, number });
  await tryGet("/market/actions/", { limit: 2, action_types: "buy", sort_by: "created_at desc", external_collection_number: number });
}
