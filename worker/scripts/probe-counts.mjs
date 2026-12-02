// Read-only: shows where "how many lots are listed per collection" can be read from (Portals API, Fragment pages).
const key = process.env.PORTALS_API_KEY;
const B = "https://portal-market.com/partners";
const show = (t, v) => console.log(`\n=== ${t}\n` + String(typeof v === "string" ? v : JSON.stringify(v, null, 1)).slice(0, 1800));
const pget = async (p) => { const r = await fetch(B + p, { headers: { accept: "application/json", authorization: "partners " + key } }); return { s: r.status, j: await r.json().catch(() => null) }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (key) {
  const pv = await pget("/collections/preview"); await sleep(1300);
  show("preview status " + pv.s + ", first 2", (pv.j?.collections ?? []).slice(0, 2));
  show("preview top-level keys", Object.keys(pv.j ?? {}));
  const s = await pget("/nfts/search?status=listed&limit=1&collection_ids=" + encodeURIComponent((pv.j?.collections ?? [])[0]?.id ?? "")); await sleep(1300);
  show("search status " + s.s + " top-level keys", Object.keys(s.j ?? {}));
  show("search sample", { ...s.j, results: (s.j?.results ?? []).slice(0, 1) });
}
for (const url of ["https://fragment.com/gifts?filter=sale", "https://fragment.com/gifts/plushpepe?filter=sale"]) {
  const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" } });
  const h = await r.text();
  show(`${url} -> ${r.status}, ${h.length} bytes`, [...h.matchAll(/[^<>]{0,60}(items?|шт|for sale|On sale|total)[^<>]{0,60}/gi)].slice(0, 15).map((m) => m[0].trim()).join("\n"));
  show("filter/collection chips", [...h.matchAll(/data-value="[^"]*"[^>]*>[\s\S]{0,120}/g)].slice(0, 8).map((m) => m[0].replace(/\s+/g, " ")).join("\n"));
}
