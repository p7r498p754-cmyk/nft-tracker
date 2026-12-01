// Read-only: what animation formats Portals and Fragment expose for gifts (URL shape, content type, size).
const KEY = process.env.PORTALS_API_KEY ?? "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const head = async (url) => {
  try {
    const r = await fetch(url, { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)" } });
    const buf = new Uint8Array(await r.arrayBuffer());
    const magic = Array.from(buf.slice(0, 8)).map((b) => b.toString(16).padStart(2, "0")).join(" ");
    return `${r.status} ${r.headers.get("content-type")} ${buf.length} bytes, first bytes: ${magic}, text start: ${JSON.stringify(new TextDecoder().decode(buf.slice(0, 40)))}`;
  } catch (e) { return "error " + e.message; }
};
await sleep(1500);
const res = await fetch("https://portal-market.com/partners/market/actions/?action_types=listing&limit=20&offset=0&sort_by=created_at+desc",
  { headers: { accept: "application/json", authorization: "partners " + KEY } });
const data = await res.json().catch(() => ({}));
const acts = (data.actions ?? []).filter((a) => a?.nft);
console.log("portals status", res.status, "actions", acts.length);
for (const a of acts.slice(0, 3)) {
  const n = a.nft;
  console.log("\n", n.name, "#" + n.external_collection_number, "has_animation:", n.has_animation);
  console.log(" photo_url:", n.photo_url);
  console.log(" animation_url:", n.animation_url);
  console.log(" attributes:", JSON.stringify(n.attributes));
  if (n.photo_url) console.log(" photo ->", await head(n.photo_url));
  if (n.animation_url) console.log(" animation ->", await head(n.animation_url));
}
console.log("\n== Fragment gift page media ==");
const list = await (await fetch("https://fragment.com/gifts?sort=listed&filter=sale", { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)" } })).text();
const href = list.match(/href="(\/gift\/[a-z0-9_]+-\d+)/i)?.[1];
const page = await (await fetch("https://fragment.com" + href, { headers: { "user-agent": "Mozilla/5.0 (compatible; NFTTracker explore)" } })).text();
console.log("item", href);
const media = [...new Set([...page.matchAll(/https?:\/\/[^"' )]+\.(?:tgs|json|lottie|mp4|webm|gif|webp|jpg|png)(?:\?[^"' )]*)?/gi)].map((m) => m[0]))];
console.log(media.slice(0, 15).join("\n"));
for (const u of media.filter((u) => /tgs|json|lottie|mp4|webm|gif/i.test(u)).slice(0, 3)) console.log(u, "->", await head(u));
