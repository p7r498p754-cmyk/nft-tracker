// Read-only: compares Fragment's cheapest listed price with Portals' floor (are they the same coin?).
const key = process.env.PORTALS_API_KEY;
const UA = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)" };
const f = await (await fetch("https://portal-market.com/partners/collections/floors", { headers: { authorization: "partners " + key, accept: "application/json" } })).json();
const html = await (await fetch("https://fragment.com/gifts/bdaycandle?sort=price_asc&filter=sale", { headers: UA })).text();
const i = html.indexOf('class="tm-grid-item"');
console.log("ITEM HTML:", html.slice(i, i + 900).replace(/\s+/g, " "));
console.log("currency hints:", [...new Set([...html.matchAll(/icon-(ton|gram|usdt|stars?)[a-z-]*/gi)].map((m) => m[0]))].join(", "));
for (const k of ["bdaycandle", "berrybox", "bigyear", "plushpepe", "astralshard", "algorithmcup"]) {
  const h = await (await fetch(`https://fragment.com/gifts/${k}?sort=price_asc&filter=sale`, { headers: UA })).text();
  const prices = [...h.matchAll(/class="tm-grid-item-value tm-value[^"]*"[^>]*>\s*(\d[\d.,\s]*?)\s*</g)].map((m) => Number(m[1].replace(/[,\s]/g, ""))).filter(Boolean);
  console.log(`${k}: portals floor=${f.floorPrices?.[k]} fragment min=${Math.min(...prices)} (first 5: ${prices.slice(0, 5)})`);
}
