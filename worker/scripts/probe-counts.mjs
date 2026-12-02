// Read-only probe of listing-count sources (structure only, no secrets printed).
const key = process.env.PORTALS_API_KEY;
const B = "https://portal-market.com/partners";
const show = (t, v) => console.log(`\n=== ${t}\n` + String(typeof v === "string" ? v : JSON.stringify(v, null, 1)).slice(0, 3500));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" };
if (key) {
  for (const path of ["/openapi.json", "/docs/openapi.json", "/swagger.json"]) {
    let r;
    for (let a = 0; a < 5; a++) { r = await fetch(B + path, { headers: { accept: "application/json", authorization: "partners " + key } }); if (r.status !== 429) break; await sleep(8000); }
    await sleep(1300);
    const t = await r.text();
    show(`${path} -> ${r.status}, ${t.length}b`, "");
    try {
      const j = JSON.parse(t);
      const op = j.paths?.["/nfts/search"]?.get ?? j.paths?.["/partners/nfts/search"]?.get;
      show("search params", (op?.parameters ?? []).map((p) => `${p.name} (${p.schema?.type ?? ""}${p.schema?.items ? " array" : ""})`).join(", "));
      show("all paths", Object.keys(j.paths ?? {}).join("\n"));
      break;
    } catch { /* next */ }
  }
}
const page = await (await fetch("https://fragment.com/gifts/hoarsehorse?filter=sale", { headers: UA })).text();
const hash = page.match(/apiUrl":"([^"]+)"/)?.[1]?.replace(/\\\//g, "/");
show("api url found", String(Boolean(hash)));
if (hash) {
  const body = (extra) => new URLSearchParams({ type: "gifts", query: "", collection: "hoarsehorse", sort: "price_asc", filter: "sale", ...extra });
  for (const off of ["", "50"]) {
    const r = await fetch("https://fragment.com" + hash + "&method=searchAuctions", { method: "POST", headers: { ...UA, "content-type": "application/x-www-form-urlencoded; charset=UTF-8", "x-requested-with": "XMLHttpRequest" }, body: body(off ? { offset_id: off } : {}) });
    const t = await r.text();
    let j = null; try { j = JSON.parse(t); } catch { /* html */ }
    show(`POST offset=${off} -> ${r.status}, ${t.length}b raw=${t.slice(0, 120)}`, j ? { ok: j.ok, next_offset: j.next_offset, next_offset_id: j.next_offset_id, items: (String(j.html ?? "").match(/tm-grid-item"/g) ?? []).length } : t.slice(0, 200));
  }
}
