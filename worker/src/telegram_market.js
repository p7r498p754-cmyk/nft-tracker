import { activeUsers, ensureSchema, forUser, migrateLegacy } from "./db.js";
import { filters } from "./watch.js";
import { scanFragment } from "./scan.js";

export async function telegramMarketIngest(request, env, now = Date.now()) {
  const secret = env.TELEGRAM_MARKET_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return new Response("Forbidden", { status: 403 });
  }
  let rows;
  try {
    const body = await request.text();
    if (body.length > 65536) return new Response("Batch too large", { status: 413 });
    rows = JSON.parse(body);
    if (rows?.action === "collections") {
      await ensureSchema(env);
      await migrateLegacy(env);
      const collections = new Set();
      for (const user of await activeUsers(env)) {
        for (const filter of await filters(forUser(env, user.uid, user.data))) {
          if (filter.market === "telegram" && !filter.paused && !filter.discount && filter.name) {
            collections.add(filter.name);
          }
        }
      }
      return Response.json({ collections: [...collections].sort() });
    }
    if (!Array.isArray(rows) || rows.length > 100) throw new Error();
  } catch {
    return new Response("Invalid batch", { status: 400 });
  }
  const events = [];
  for (const row of rows) {
    if (!row || typeof row.slug !== "string" || !/^[a-z0-9]+-[1-9][0-9]*$/i.test(row.slug) ||
        typeof row.collection !== "string" || !row.collection.trim() || row.collection.length > 80 ||
        !Number.isSafeInteger(row.stars) || row.stars <= 0) continue;
    const attr = key => typeof row[key] === "string" ? row[key].slice(0,80) : "";
    events.push({ id:row.slug.toLowerCase(), market:"telegram", type:"listing", at:now,
      name:row.collection, number:row.slug.split("-").pop(), price:row.stars,
      model:attr("model"), backdrop:attr("backdrop"), symbol:attr("symbol"), enriched:true,
      link:"https://t.me/nft/" + row.slug });
  }
  if (!events.length) return Response.json({ listings:0, sent:0 });
  const result = await scanFragment(env, now, () => events, "telegram");
  return Response.json(result, { status: result.error ? 503 : 200 });
}
