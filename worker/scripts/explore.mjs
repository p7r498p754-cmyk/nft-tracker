// Read-only exploration of public/partner sources for the full lists of collections, backdrops and patterns.
// Prints structure (field names, counts, a few example names). Never prints the API key.
const KEY = process.env.PORTALS_API_KEY ?? "";
const shape = (v, depth = 0) => {
  if (Array.isArray(v)) return `array(${v.length})` + (v.length && depth < 2 ? " of " + shape(v[0], depth + 1) : "");
  if (v && typeof v === "object") return "{" + Object.entries(v).slice(0, 14).map(([k, x]) => `${k}: ${depth < 2 ? shape(x, depth + 1) : typeof x}`).join(", ") + "}";
  return typeof v === "string" ? `string(${JSON.stringify(v.slice(0, 40))})` : typeof v;
};
const get = async (url, headers = {}) => {
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)", ...headers }, redirect: "follow" });
    const text = await res.text();
    return { status: res.status, text, type: res.headers.get("content-type") ?? "" };
  } catch (e) {
    return { status: 0, text: "", type: String(e.message ?? e) };
  }
};

console.log("== StarPrice catalog ==");
{
  const r = await get("https://starprice.net/api/v1/gifts");
  console.log("status", r.status);
  try { const d = JSON.parse(r.text); console.log(shape(d)); console.log("names:", (d.gifts ?? []).slice(0, 5).map((g) => g.name).join(", "), "... total", (d.gifts ?? []).length); }
  catch { console.log("not json:", r.text.slice(0, 120)); }
}

console.log("\n== Portals partner API probes (GET only) ==");
for (const path of ["/collections?limit=2", "/collections/", "/collections/filters", "/nfts/filters", "/market/filters",
                    "/filters", "/attributes", "/collections/attributes", "/gifts/collections", "/market/collections"]) {
  const r = await get("https://portal-market.com/partners" + path, { accept: "application/json", authorization: "partners " + KEY });
  let info = "";
  try { info = shape(JSON.parse(r.text)); } catch { info = r.text.slice(0, 80).replace(/\s+/g, " "); }
  console.log(`${r.status} ${path} -> ${info.slice(0, 600)}`);
}

console.log("\n== Portals docs (public) ==");
for (const url of ["https://docs.portals.tg/ru/developers/api", "https://docs.portals.tg/developers/api", "https://docs.portals.tg/ru/developers/api/get-nfts-search"]) {
  const r = await get(url);
  const links = [...new Set([...r.text.matchAll(/href="([^"]*(?:api|developers)[^"]*)"/g)].map((m) => m[1]))].slice(0, 60);
  console.log(url, "->", r.status, r.type.slice(0, 30), "len", r.text.length);
  if (links.length) console.log("  links:", links.join(" "));
  if (r.text.includes("collection") && r.status === 200) {
    const hits = [...r.text.matchAll(/(?:GET|POST)\s*\/[a-z_\/{}-]+/gi)].map((m) => m[0]);
    if (hits.length) console.log("  endpoints:", [...new Set(hits)].join(" | "));
  }
}

console.log("\n== Fragment collection page ==");
{
  const r = await get("https://fragment.com/gifts/plushpepe");
  console.log("status", r.status, "len", r.text.length);
  for (const word of ["Backdrop", "Symbol", "Model", "filters", "tm-gift"]) console.log(" has", word, r.text.includes(word));
  const m = r.text.match(/data-(?:filter|options)[^>]{0,200}/);
  if (m) console.log(" sample attr:", m[0].slice(0, 200));
}
