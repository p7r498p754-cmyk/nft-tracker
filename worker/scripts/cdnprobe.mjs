// Read-only: checks which public image URLs exist for gift models, backdrops and patterns.
const urls = [
  "https://cdn.changes.tg/gifts/models/Victory%20Medal/png/Clown.png",
  "https://cdn.changes.tg/gifts/models/Plush%20Pepe/png/Original.png",
  "https://cdn.changes.tg/gifts/patterns/Plush%20Pepe/png/Moon.png",
  "https://cdn.changes.tg/gifts/backdrops.json",
  "https://api.changes.tg/model/Victory%20Medal/Clown.png",
  "https://api.changes.tg/models/Victory%20Medal",
  "https://api.changes.tg/backdrops",
  "https://api.changes.tg/symbols/Plush%20Pepe",
  "https://api.changes.tg/gifts",
];
for (const u of urls) {
  try { const r = await fetch(u); const b = await r.arrayBuffer(); console.log(r.status, r.headers.get("content-type"), b.byteLength, u, r.headers.get("content-type")?.includes("json") ? new TextDecoder().decode(b).slice(0, 300) : ""); }
  catch (e) { console.log("ERR", u, e.message); }
}
