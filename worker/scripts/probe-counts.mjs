// Read-only probe: which /nfts/search parameter filters by collection (structure only).
const key = process.env.PORTALS_API_KEY;
const B = "https://portal-market.com/partners";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pget = async (p) => { for (let a = 0; a < 6; a++) { const r = await fetch(B + p, { headers: { accept: "application/json", authorization: "partners " + key } }); if (r.status === 429) { await sleep(8000); continue; } const t = await r.text(); await sleep(1300); let j = null; try { j = JSON.parse(t); } catch { /* */ } return { s: r.status, j, t }; } return { s: 429 }; };
const pv = await pget("/collections/preview");
const c = (pv.j?.collections ?? []).find((x) => x.short_name === "hoarsehorse");
console.log("collection", c?.id, c?.name);
const tries = [
  `status=listed&collection_id=${c.id}&limit=20`, `status=listed&collection_ids[]=${c.id}&limit=20`, `status=listed&collection_ids=${c.id}&limit=20`,
  `status=listed&collections=${c.id}&limit=20`, `status=listed&collection=${c.short_name}&limit=20`, `status=listed&collection_name=${encodeURIComponent(c.name)}&limit=20`,
  `status=listed&collection_short_name=${c.short_name}&limit=20`, `status=listed&name=${encodeURIComponent(c.name)}&limit=20`, `status=listed&limit=100`, `status=listed&limit=20&sort_by=price+asc`,
];
for (const q of tries) {
  const r = await pget("/nfts/search?" + q.replace(c.id, "ID"));
  const rr = await pget("/nfts/search?" + q);
  const names = [...new Set((rr.j?.results ?? []).map((x) => x.name))];
  console.log(`${rr.s} results=${rr.j?.results?.length} total=${rr.j?.total_count} names=${names.slice(0, 3)} :: ${q.replace(c.id, "ID")} ${rr.s >= 400 ? (rr.t ?? "").slice(0, 150) : ""}`);
}
