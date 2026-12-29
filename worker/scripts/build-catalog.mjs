// Builds src/catalog.json: every collection, backdrop and pattern, straight from the Portals partner API.
// Runs at deploy time (and daily) so the Worker never downloads the big lists itself.
import { writeFileSync } from "node:fs";

const BASE = "https://portal-market.com/partners";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const names = (o) => (o && typeof o === "object" ? Object.keys(o) : []);
const uniqSorted = (a) => [...new Set(a.filter((x) => typeof x === "string" && x.trim()))]
  .sort((x, y) => x.localeCompare(y, "en", { sensitivity: "base" }));

// Pure: raw API answers -> compact catalog.
export function buildCatalog(preview, attrs, backdrops, now = new Date()) {
  const collections = (preview?.collections ?? []).filter((c) => c && typeof c.name === "string" && c.name.trim())
    .map((c) => ({ name: c.name.trim(), short: String(c.short_name ?? "").trim() }));
  const byShort = new Map(collections.map((c) => [c.short, c.name]));
  const out = { at: now.toISOString(), collections: collections.map((c) => c.name).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })),
                backdrops: uniqSorted(names(backdrops?.floorPrices)), backdropsBy: {}, symbols: {}, models: {} };
  for (const [short, c] of Object.entries(attrs?.attribute_floors ?? {})) {
    const name = byShort.get(short);
    if (!name || !c || typeof c !== "object") continue;
    const bd = uniqSorted(names(c.backdrops ?? c.backgrounds));
    const sym = uniqSorted(names(c.symbols ?? c.patterns));
    const mod = uniqSorted(names(c.models));
    if (bd.length) out.backdropsBy[name] = bd;
    if (sym.length) out.symbols[name] = sym;
    if (mod.length) out.models[name] = mod;
  }
  for (const m of attrs?.models ?? []) {            // fallback source for models
    if (m?.collection_name && m?.name && !out.models[m.collection_name]?.includes(m.name)) (out.models[m.collection_name] ??= []).push(m.name);
  }
  out.allBackdrops = uniqSorted([...out.backdrops, ...Object.values(out.backdropsBy).flat()]);
  return out;
}

export const summary = (c) => `коллекций ${c.collections.length}, фонов ${c.allBackdrops.length}, ` +
  `коллекций с узорами ${Object.keys(c.symbols).length} (узоров ${Object.values(c.symbols).reduce((n, a) => n + a.length, 0)}), ` +
  `коллекций с моделями ${Object.keys(c.models).length}`;

if (process.argv[1]?.endsWith("build-catalog.mjs")) {
  const key = process.env.PORTALS_API_KEY;
  if (!key) { console.log("::warning::PORTALS_API_KEY не задан, каталог остаётся прежним"); process.exit(0); }
  // The key is shared with the live Worker (1 request/second in total), so rate limits are normal: wait and retry.
  const get = async (path) => {
    for (let attempt = 1; ; attempt++) {
      await sleep(1300);
      const res = await fetch(BASE + path, { redirect: "error", headers: { accept: "application/json", authorization: "partners " + key } });
      if (res.ok) return res.json();
      if (res.status !== 429 || attempt >= 8) throw new Error(`${path}: HTTP ${res.status}`);
      console.log(`${path}: лимит запросов, повтор ${attempt}/7 через ${attempt * 10} с`);
      await sleep(attempt * 10000);
    }
  };
  try {
    const preview = await get("/collections/preview");
    const backdrops = await get("/collections/backdrops/floors");
    const attrs = await get("/collections/attribute-floors");
    const catalog = buildCatalog(preview, attrs, backdrops);
    const first = Object.values(attrs.attribute_floors ?? {})[0];
    console.log("Ключи описания коллекции в attribute-floors:", names(first).join(", "));
    if (catalog.collections.length < 20) throw new Error("подозрительно маленький каталог: " + summary(catalog));
    writeFileSync(new URL("../src/catalog.json", import.meta.url), JSON.stringify(catalog));
    console.log("Каталог собран:", summary(catalog));
  } catch (e) {
    console.log(`::warning::Каталог не обновлён (${e.message}); используется прежний`);
  }
}
