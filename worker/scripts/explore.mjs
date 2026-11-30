// Read-only exploration: the Portals docs pages for collection/backdrop/attribute lists, plus throttled GET probes.
const KEY = process.env.PORTALS_API_KEY ?? "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shape = (v, depth = 0) => {
  if (Array.isArray(v)) return `array(${v.length})` + (v.length && depth < 3 ? " of " + shape(v[0], depth + 1) : "");
  if (v && typeof v === "object") return "{" + Object.entries(v).slice(0, 16).map(([k, x]) => `${k}: ${depth < 3 ? shape(x, depth + 1) : typeof x}`).join(", ") + "}";
  return typeof v === "string" ? `string(${JSON.stringify(v.slice(0, 40))})` : typeof v;
};
const get = async (url, headers = {}) => {
  try {
    const res = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)", ...headers }, redirect: "follow" });
    return { status: res.status, text: await res.text() };
  } catch (e) {
    return { status: 0, text: String(e.message ?? e) };
  }
};
const strip = (html) => html
  .replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/\s+/g, " ").trim();

console.log("== DOCS ==");
for (const page of ["get-collections-floors", "get-collections-backdrops-floors", "get-collections-attribute-floors",
                    "get-collections-models-backgrounds-floors", "get-collections-preview"]) {
  const r = await get(`https://docs.portals.tg/developers/api/${page}`);
  const text = strip(r.text);
  const at = text.search(/\b(GET|POST)\s+\/?/);
  console.log(`\n--- ${page} (${r.status}) ---`);
  console.log(text.slice(Math.max(0, at - 40), Math.max(0, at - 40) + 1500));
}

console.log("\n== PROBES (throttled) ==");
for (const path of ["/collections/floors", "/collections/backdrops/floors", "/collections/backdrops-floors", "/collections/attribute-floors",
                    "/collections/attributes/floors", "/collections/models-backgrounds/floors", "/collections/models-backgrounds-floors",
                    "/collections/preview"]) {
  await sleep(1300);
  const r = await get("https://portal-market.com/partners" + path, { accept: "application/json", authorization: "partners " + KEY });
  let info;
  try { info = shape(JSON.parse(r.text)); } catch { info = r.text.slice(0, 80).replace(/\s+/g, " "); }
  console.log(`${r.status} ${path} -> ${info.slice(0, 700)}`);
}
