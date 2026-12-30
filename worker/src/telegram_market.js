import { activeUsers, ensureSchema, forUser, migrateLegacy, kvGet, kvSetJson, scanEnv } from "./db.js";
import { filters, telegramFilter, learn } from "./watch.js";
import { allowance, usableFilters } from "./plans.js";
import { scanFragment } from "./scan.js";
import { FEATURED, snapshotKey } from "./market_api.js";
import { shortName } from "./card.js";

async function targets(env, now, featured) {
  await ensureSchema(env);
  await migrateLegacy(env);
  const collections = new Set(), discounts = new Set(), exact = new Map(), shared = scanEnv(env);
  for (const user of await activeUsers(env)) {
    const e = forUser(shared, user.uid, user.data);
    if (await kvGet(e,"active","1") !== "1") continue;
    const items = (await filters(e));
    if (!items.some(telegramFilter)) continue;
    for (const f of usableFilters(items,(await allowance(e,now)).limits)) {
      if (!telegramFilter(f)) continue;
      collections.add(f.name);
      if (f.discount) discounts.add(f.name);
      if (f.fromNo && f.fromNo === f.toNo) {
        if (!exact.has(f.name)) exact.set(f.name,new Set());
        exact.get(f.name).add(f.fromNo);
      }
    }
  }
  return Response.json({collections:[...collections].sort(), ...(discounts.size ? {discounts:[...discounts]} : {}), ...(featured ? {featured:FEATURED} : {}), ...(exact.size ?
    {exact:Object.fromEntries([...exact].map(([name,set])=>[name,[...set]]))} : {})});
}

export async function telegramMarketIngest(request, env, now = Date.now()) {
  const secret = env.TELEGRAM_MARKET_SECRET;
  if (!secret || request.headers.get("authorization") !== "Bearer " + secret) {
    return new Response("Forbidden", { status: 403 });
  }
  let rows, collection;
  try {
    const body = await request.text();
    if (body.length > 65536) return new Response("Batch too large", { status: 413 });
    rows = JSON.parse(body);
    if (rows?.action === "collections") {
      // Keep the picker usable when the Portals catalog has never been populated.
      if (Array.isArray(rows.catalog)) {
        await ensureSchema(env);
        const names = [...new Set(rows.catalog.filter(n=>typeof n==="string" && n.length<=80 && shortName(n)))].slice(0,500).sort();
        if (names.length && await kvGet(env,"tg:catalog") !== JSON.stringify(names)) {
          await learn(env,names.map(name=>({name})));
          await kvSetJson(env,"tg:catalog",names);
        }
      }
      return targets(env, now, rows.featured);
    }
    if (rows?.action === "snapshot") {
      collection = rows.collection;
      if (typeof collection !== "string" || !shortName(collection) || collection.length > 80) throw new Error();
      rows = rows.rows;
    }
    if (!Array.isArray(rows) || rows.length > 100) throw new Error();
  } catch {
    return new Response("Invalid batch", { status: 400 });
  }
  const events = [], floor = [], lots = [], seen = new Set();
  for (const row of rows) {
    if (!row || typeof row.slug !== "string" || !/^[a-z0-9]{1,80}-[1-9][0-9]{0,8}$/i.test(row.slug) ||
        typeof row.collection !== "string" || !row.collection.trim() || row.collection.length > 80 ||
        (collection && shortName(collection) !== shortName(row.collection)) ||
        !Number.isSafeInteger(row.stars) || row.stars <= 0 || seen.has(row.slug.toLowerCase())) continue;
    seen.add(row.slug.toLowerCase());
    const attr = key => typeof row[key] === "string" ? row[key].slice(0,80) : "";
    const ev = { id:row.slug.toLowerCase(), market:"telegram", type:"listing", at:now,
      name:collection || row.collection, number:row.slug.split("-").pop(), price:row.stars,
      model:attr("model"), backdrop:attr("backdrop"), symbol:attr("symbol"), enriched:true,
      link:"https://t.me/nft/" + row.slug };
    events.push(ev);
    if (collection && row.floor_sample === true && !row.targeted && shortName(collection) === ev.id.split("-")[0]) floor.push(ev);
    if (!row.targeted) lots.push({slug:row.slug, name:ev.name, price:ev.price, model:ev.model, backdrop:ev.backdrop, symbol:ev.symbol});
  }
  // Only the price-sorted Stars page can establish the floor. Never mix in recent or targeted results.
  floor.sort((a,b)=>a.price-b.price);
  if (floor.length >= 2 && floor[0].price < floor[1].price) floor[0].otherFloor = floor[1].price;
  if (collection && FEATURED.some(n=>shortName(n)===shortName(collection))) {
    await ensureSchema(env);
    await learn(env, events);
    await kvSetJson(env,snapshotKey(collection),{at:now,lots:lots.sort((a,b)=>a.price-b.price).slice(0,12)});
  }
  if (!events.length && !collection) return Response.json({ listings:0, sent:0 });
  const result = await scanFragment(env, now, () => events, "telegram", collection);
  if (result.skipped && collection) await kvSetJson(env,"telegram",{ok_at:now,listings:events.length,sent:0});
  return Response.json(result, { status: result.error ? 503 : 200 });
}
