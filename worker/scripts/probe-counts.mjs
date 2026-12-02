// Read-only: shows where "how many lots are listed per collection" can be read from (Portals API, Fragment pages).
const key = process.env.PORTALS_API_KEY;
const B = "https://portal-market.com/partners";
const show = (t, v) => console.log(`\n=== ${t}\n` + String(typeof v === "string" ? v : JSON.stringify(v, null, 1)).slice(0, 2500));
const pget = async (p) => { const r = await fetch(B + p, { headers: { accept: "application/json", authorization: "partners " + key } }); return { s: r.status, j: await r.json().catch(() => null) }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
if (key) {
  const pv = await pget("/collections/preview"); await sleep(1300);
  const pepe = (pv.j?.collections ?? []).find((c) => c.short_name === "plushpepe");
  for (const q of [`status=listed&collection_id=${pepe?.id}&limit=1`, `status=listed&collection_ids=${pepe?.id}&limit=1&offset=0`, `status=listed&limit=1`, `collection_id=${pepe?.id}&limit=1`]) {
    const s = await pget("/nfts/search?" + q); await sleep(1300);
    show(`search ?${q.replace(pepe?.id, "ID")} -> ${s.s} total_count=${s.j?.total_count} results=${s.j?.results?.length} name0=${s.j?.results?.[0]?.name}`, "");
  }
  show("pepe preview", pepe);
}
const h = await (await fetch("https://fragment.com/gifts?filter=sale", { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" } })).text();
const i = h.indexOf('href="/gifts/plushpepe"');
show("chip html for plushpepe", h.slice(i - 40, i + 700).replace(/\s+/g, " "));
const p = await (await fetch("https://fragment.com/gifts/plushpepe?filter=sale", { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" } })).text();
show("pepe page: counters", [...p.matchAll(/[^<>]{0,50}\d[\d ,]*\s*(?:items|gifts|for sale|on sale)[^<>]{0,40}|class="[^"]*(?:count|total)[^"]*"[^>]*>[^<]{0,40}/gi)].slice(0, 12).map((m) => m[0].trim()).join("\n"));
show("pepe page: grid items", String((p.match(/tm-grid-item /g) ?? []).length));
