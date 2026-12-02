// Read-only probe of listing-count sources (structure only).
const key = process.env.PORTALS_API_KEY;
const B = "https://portal-market.com/partners";
const show = (t, v) => console.log(`\n=== ${t}\n` + String(typeof v === "string" ? v : JSON.stringify(v, null, 1)).slice(0, 3000));
const pget = async (p) => { const r = await fetch(B + p, { headers: { accept: "application/json", authorization: "partners " + key } }); return { s: r.status, j: await r.json().catch(() => null) }; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" };
if (key) {
  const pv = await pget("/collections/preview"); await sleep(1300);
  const by = (k) => (pv.j?.collections ?? []).find((c) => c.short_name === k);
  for (const k of ["hoarsehorse", "plushpepe"]) {
    for (const q of [`status=listed&collection_ids=${by(k)?.id}&limit=20&offset=0`, `status=listed&collection_ids=${by(k)?.id}&limit=20&offset=20`, `status=listed&collection_ids=${by(k)?.id}&limit=50&offset=0&sort_by=price+asc`]) {
      const s = await pget("/nfts/search?" + q); await sleep(1300);
      show(`${k} ?${q.replace(by(k)?.id, "ID")} -> ${s.s} results=${s.j?.results?.length} total=${s.j?.total_count} firstPrice=${s.j?.results?.[0]?.price} lastPrice=${s.j?.results?.at(-1)?.price}`, "");
    }
  }
}
for (const url of ["https://fragment.com/gifts/hoarsehorse?filter=sale", "https://fragment.com/gifts/hoarsehorse"]) {
  const p = await (await fetch(url, { headers: UA })).text();
  show(url + " size " + p.length, "");
  show(" items: tm-grid-item=" + (p.match(/tm-grid-item/g) ?? []).length + " tm-status-avail=" + (p.match(/tm-status-avail/g) ?? []).length + " gift hrefs=" + (p.match(/href="\/gift\/hoarsehorse-\d+/g) ?? []).length, "");
  show(" tabs/filters", [...p.matchAll(/<(?:a|div|button)[^>]*(?:filter=sale|js-filter-sale|tm-main-tab|tm-tabs)[^>]*>[\s\S]{0,160}/g)].slice(0, 8).map((m) => m[0].replace(/\s+/g, " ")).join("\n"));
  show(" header counters", [...p.matchAll(/(?:tm-section-header|tm-main-intro|tm-section-subscribers|tm-search-count)[^>]*>[\s\S]{0,200}/g)].slice(0, 5).map((m) => m[0].replace(/\s+/g, " ")).join("\n"));
  show(" api hints", [...p.matchAll(/(?:apiUrl|hash=|"(?:next_offset|offset|has_more)"|data-next-offset|tm-more)[^<]{0,100}/g)].slice(0, 6).map((m) => m[0]).join("\n"));
}
const h = await (await fetch("https://fragment.com/gifts?filter=sale", { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" } })).text();
const i = h.indexOf('href="/gifts/plushpepe"');
show("chip html for plushpepe", h.slice(i - 40, i + 700).replace(/\s+/g, " "));
const p = await (await fetch("https://fragment.com/gifts/plushpepe?filter=sale", { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" } })).text();
show("pepe page: counters", [...p.matchAll(/[^<>]{0,50}\d[\d ,]*\s*(?:items|gifts|for sale|on sale)[^<>]{0,40}|class="[^"]*(?:count|total)[^"]*"[^>]*>[^<]{0,40}/gi)].slice(0, 12).map((m) => m[0].trim()).join("\n"));
show("pepe page: grid items", String((p.match(/tm-grid-item /g) ?? []).length));
