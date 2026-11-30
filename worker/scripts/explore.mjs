// Read-only: structure of a single Fragment gift page (attributes, price).
const get = async (url) => {
  try {
    const res = await fetch(url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)" } });
    return { status: res.status, text: await res.text() };
  } catch (e) { return { status: 0, text: String(e.message ?? e) }; }
};
const list = await get("https://fragment.com/gifts?sort=listed&filter=sale");
const items = list.text.match(/<a[^>]*class="[^"]*tm-grid-item[^"]*"[\s\S]*?<\/a>/g) ?? [];
const sale = items.filter((i) => i.includes("For sale"));
console.log("items:", items.length, "for sale:", sale.length);
console.log("status classes:", [...new Set(items.flatMap((i) => [...i.matchAll(/tm-status-(\w+)/g)].map((m) => m[1])))].join(", "));
const pick = sale[0] ?? items[0];
const href = pick.match(/href="([^"?]+)/)[1];
console.log("item:", href);
const page = await get("https://fragment.com" + href);
console.log("status", page.status, "bytes", page.text.length);
for (const word of ["Model", "Backdrop", "Symbol", "Price", "Owner"]) {
  const i = page.text.indexOf(">" + word + "<");
  console.log(`\n--- around ${word} (${i}) ---`);
  if (i >= 0) console.log(page.text.slice(Math.max(0, i - 120), i + 520).replace(/\s+/g, " "));
}
const ld = page.text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
console.log("\nld+json:", ld ? ld[1].replace(/\s+/g, " ").slice(0, 400) : "none");
