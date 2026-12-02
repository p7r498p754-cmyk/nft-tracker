// Read-only: the Portals Partners API documentation for offers (text of the doc pages).
const UA = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)" };
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ")
  .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const index = await (await fetch("https://docs.portals.tg/developers/api", { headers: UA })).text();
const slugs = [...new Set([...index.matchAll(/href="\/developers\/api\/([a-z0-9-]*offer[a-z0-9-]*)"/g)].map((m) => m[1]))];
console.log("offer pages:", slugs.join(", "));
const want = slugs.filter((s) => /^(post-offers|get-offers-placed|post-offers-offer-id-cancel|get-offers-nft|patch-offers)/.test(s)).slice(0, 4);
for (const slug of want) {
  const html = await (await fetch("https://docs.portals.tg/developers/api/" + slug, { headers: UA })).text();
  const text = strip(html);
  const start = Math.max(0, text.search(/(POST|GET|PATCH)\s+\/?(partners\/)?offers/));
  console.log(`\n--- ${slug} ---\n` + text.slice(start, start + 2600));
}
const auth = strip(await (await fetch("https://docs.portals.tg/developers/", { headers: UA })).text());
console.log("\n--- docs home (auth, write access, limits) ---\n" + auth.slice(0, 1800));
