// Read-only exploration of Fragment and StarPrice data (structure only).
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (url, opts = {}) => {
  try {
    const res = await fetch(url, { redirect: "follow", ...opts, headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)", ...(opts.headers ?? {}) } });
    return { status: res.status, text: await res.text() };
  } catch (e) { return { status: 0, text: String(e.message ?? e) }; }
};

console.log("== STARPRICE one gift (full) ==");
{
  const r = await get("https://starprice.net/api/v1/gifts");
  const d = JSON.parse(r.text);
  console.log(JSON.stringify(d.gifts[0]).slice(0, 1800));
  console.log("rates:", JSON.stringify(d.rates));
  console.log("size bytes:", r.text.length);
  const markets = new Set();
  for (const g of d.gifts) for (const o of g.offers ?? []) markets.add(o.market + "/" + o.currency);
  console.log("markets:", [...markets].join(", "));
}

console.log("\n== FRAGMENT list pages ==");
for (const url of ["https://fragment.com/gifts?sort=listed&filter=sale", "https://fragment.com/gifts/plushpepe?sort=listed&filter=sale"]) {
  const r = await get(url);
  console.log(`\n--- ${url} -> ${r.status}, ${r.text.length} bytes`);
  const items = r.text.match(/<a[^>]*class="[^"]*tm-grid-item[^"]*"[\s\S]*?<\/a>/g) ?? [];
  console.log("grid items:", items.length);
  for (const it of items.slice(0, 2)) console.log(it.replace(/\s+/g, " ").slice(0, 900));
  const api = r.text.match(/"apiUrl"\s*:\s*"[^"]+"/);
  console.log("apiUrl:", api ? api[0] : "none");
  const hash = r.text.match(/hash=([0-9a-f]{10,})/);
  console.log("page has api hash:", Boolean(hash));
}
