// Read-only probe: which /nfts/search parameter filters by collection (structure only).
const key = process.env.PORTALS_API_KEY;
const B = "https://portal-market.com/partners";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pget = async (p) => { for (let a = 0; a < 6; a++) { const r = await fetch(B + p, { headers: { accept: "application/json", authorization: "partners " + key } }); if (r.status === 429) { await sleep(8000); continue; } const t = await r.text(); await sleep(1300); let j = null; try { j = JSON.parse(t); } catch { /* */ } return { s: r.status, j, t }; } return { s: 429 }; };
const pv = await pget("/collections/preview");
const c = (pv.j?.collections ?? []).find((x) => x.short_name === "hoarsehorse");
console.log("collection", c?.id, c?.name);
const base = `status=listed&collection_id=${c.id}&limit=50`;
const ids = async (q) => { const r = await pget("/nfts/search?" + q); return { s: r.s, ids: (r.j?.results ?? []).map((x) => x.tg_id), t: r.s >= 400 ? (r.t ?? "").slice(0, 120) : "" }; };
const first = await ids(base);
console.log(`BASE ${first.s} n=${first.ids.length} first=${first.ids[0]} last=${first.ids.at(-1)}`);
for (const extra of ["offset=50", "page=2", "skip=50", "offset=50&limit=50", "cursor=50", "page=1", "offset=20"]) {
  const r = await ids(base.replace("&limit=50", "") + "&limit=50&" + extra);
  console.log(`PAGE ${r.s} n=${r.ids.length} first=${r.ids[0]} same_as_base=${r.ids[0] === first.ids[0]} :: ${extra} ${r.t}`);
}
const asc = await ids(base + "&sort_by=price&sort_order=asc");
console.log(`SORT ${asc.s} n=${asc.ids.length} first=${asc.ids[0]}`);
