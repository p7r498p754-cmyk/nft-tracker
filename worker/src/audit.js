// Read-only self-check of the live data (counts, freshness, obviously wrong values). Served to the owner's tooling only.
import { since as salesSince } from "./salesparts.js";
import { kvJson } from "./db.js";
import { shortName } from "./card.js";
import { coinChart } from "./coinchart.js";

const q = async (env, sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
const one = async (env, sql, ...a) => (await env.DB.prepare(sql).bind(...a).first()) ?? {};

export async function audit(env, now = Date.now()) {
  const age = (t) => (t ? Math.round((now - t) / 60e3) + " мин" : "нет");
  const out = { problems: [] };
  const bad = (m) => out.problems.push(m);
  const floors = await kvJson(env, "floors", null);
  const rates = await kvJson(env, "rates", null);
  const listed = await kvJson(env, "listed", {});
  const thumbs = await kvJson(env, "thumbs", {});
  const cycle = await kvJson(env, "cycle", {});
  const fr = await kvJson(env, "fragment", {});
  const catalog = (await import("./editor.js")).catalogOf(env);

  out.cycle = { portals_ok: age(cycle.ok_at), error: cycle.error, failures: cycle.failures, fragment_ok: age(fr.ok_at), fragment_error: fr.error };
  if (!cycle.ok_at || now - cycle.ok_at > 10 * 60e3) bad("Проверка Portals давно не проходила");
  out.floors = { collections: Object.keys(floors?.map ?? {}).length, age: age(floors?.at), catalog: catalog.collections?.length ?? 0 };
  if (!floors || now - floors.at > 60 * 60e3) bad("Минимальные цены давно не обновлялись");
  const known = new Set((catalog.collections ?? []).map(shortName));
  const unknown = Object.keys(floors?.map ?? {}).filter((k) => !known.has(k));
  if (unknown.length) bad(`Цены есть у коллекций, которых нет в каталоге: ${unknown.slice(0, 8).join(", ")}`);
  const noFloor = [...known].filter((k) => !(floors?.map?.[k] > 0));
  out.floors.catalog_without_floor = noFloor.length;
  out.rates = rates ? { gram_rub: rates.gram_rub, star_rub: rates.star_rub, stars_per_gram: +(rates.gram_rub / rates.star_rub).toFixed(2), age: age(rates.at) } : null;
  if (rates?.at && now - rates.at > 3 * 3600e3) bad("Курс GRAM/Stars в рублях старше 3 часов (StarPrice)");
  if (!rates) bad("Курс GRAM/Stars не загружен");
  else if (!(rates.gram_rub / rates.star_rub > 0.5 && rates.gram_rub / rates.star_rub < 1000)) bad("Курс GRAM/Stars выглядит неправдоподобно");

  const recent = await salesSince(env, now - 2 * 86400e3);                          // the last two days only: a full scan of the history would burn the daily read budget
  const s = await one(env, `SELECT count(*) AS n, min(at) AS lo, max(at) AS hi, sum(price<=0) AS nonpos, count(DISTINCT name) AS names FROM ${recent} WHERE at>?`, now - 2 * 86400e3);
  out.sales = { rows: s.n, oldest: age(s.lo), newest: age(s.hi), nonpositive_prices: s.nonpos, collections: s.names };
  if (s.nonpos) bad(`Продаж с ценой ≤ 0: ${s.nonpos}`);
  if (s.hi && now - s.hi > 6 * 3600e3) bad("Последняя продажа старше 6 часов: сбор продаж мог остановиться");
  const outl = await q(env, `SELECT name, min(price) AS lo, max(price) AS hi, count(*) AS n FROM ${recent} WHERE at>? GROUP BY name HAVING hi > 50*lo AND n > 5 ORDER BY hi/lo DESC LIMIT 5`, now - 2 * 86400e3);
  if (outl.length) out.sales_wide_spread = outl;

  const d = await one(env, "SELECT count(*) AS n, count(DISTINCT day) AS days, min(day) AS first, max(day) AS last, sum(med IS NOT NULL) AS with_sales, sum(floor_lo IS NOT NULL) AS with_floor FROM daily");
  out.history = d;
  if (!d.n) bad("История цен пуста");
  const dup = await q(env, "SELECT k, name FROM daily WHERE name<>'' GROUP BY k HAVING count(DISTINCT name)>1 LIMIT 5");
  if (dup.length) bad("Один ключ коллекции с разными названиями: " + dup.map((r) => r.k).join(", "));
  const oddFloor = await q(env, "SELECT day, k, floor_lo, floor_last FROM daily WHERE floor_lo>floor_last OR floor_lo<=0 LIMIT 5");
  if (oddFloor.length) bad("Строки истории с некорректным минимумом: " + JSON.stringify(oddFloor));

  const l = (listed.portals ? Object.keys(listed.portals).length : 0);
  out.listed = { age: age(listed.at), portals: l, fragment: Object.keys(listed.fragment ?? {}).length };
  if (!listed.at || now - listed.at > 3 * 3600e3) bad("Числа лотов давно не обновлялись (сборщик listings)");
  // Cross-check: a collection cannot have a floor and zero listed lots on Portals.
  const mismatch = Object.entries(floors?.map ?? {}).filter(([k, v]) => v > 0 && listed.portals?.[k]?.[0] === 0).map(([k]) => k);
  if (mismatch.length) bad(`Есть минимальная цена, но 0 лотов на Portals: ${mismatch.slice(0, 8).join(", ")}`);
  out.thumbs = { collections_with_picture: Object.keys(thumbs).length, of: known.size };

  const cr = await kvJson(env, "crypto", null);
  out.rates_tab = { age: age(cr?.at), coins: cr?.rows?.length ?? 0, fiat: cr?.fiat?.length ?? 0, err_coins: cr?.err_coins ?? null, coins_skipped: cr?.coins_skipped ?? null, err_fiat: cr?.err_fiat ?? null };
  const ch = await coinChart(env, "BTC", "7d", now).catch((e) => ({ error: String(e?.message ?? e) }));      // live check of the chart sources
  out.rates_tab.chart = ch.error ? { ok: false, error: ch.error } : { ok: true, points: ch.pts.length, stale: !!ch.stale };
  if (ch.error) bad("График монет не работает: " + ch.error);
  out.rates_tab.prices = { usd_rub: cr?.usd_rub ?? null, coins: Object.fromEntries((cr?.rows ?? []).map((r) => [r.sym, r.usd])) };    // for cross-checking against outside sources
  if (!ch.error) out.rates_tab.chart.last_usd = ch.pts.at(-1)?.[1] ?? null;
  out.rates_tab.chart_sample = {};
  for (const sym of ["TON", "GRAM", "TRX", "ETH", "NOT"]) { const x = await coinChart(env, sym, "1d", now).catch((e) => ({ error: String(e?.message ?? e) })); out.rates_tab.chart_sample[sym] = x.error ? x.error : x.pts.length; if (x.error) bad("Нет графика " + sym + ": " + x.error); }
  const cu = await coinChart(env, "USD", "1m", now).catch((e) => ({ error: String(e?.message ?? e) }));
  out.rates_tab.chart_usd = cu.error ? { ok: false, error: cu.error } : { ok: true, points: cu.pts.length };
  if (cu.error) bad("График доллара не работает: " + cu.error);
  if (!cr?.at) bad("Курсы для вкладки «Курсы» ни разу не обновлялись");
  else { if (cr.err_coins) bad("Криптовалюты не загрузились: " + cr.err_coins); if (cr.err_fiat) bad("Курсы валют ЦБ не загрузились: " + cr.err_fiat); }
  const dl = await q(env, "SELECT kind, count(*) AS n, max(at) AS last FROM dead_letters WHERE at>? GROUP BY kind", now - 86400e3);
  out.lost_24h = Object.fromEntries(dl.map((r) => [r.kind, r.n]));                    // finally lost notifications / commands (journal table dead_letters)
  if (dl.some((r) => r.n >= 5)) bad("За сутки окончательно потеряно сообщений: " + dl.map((r) => `${r.kind} ${r.n}`).join(", ") + " (таблица dead_letters)");
  const u = await q(env, "SELECT status, count(*) AS n FROM users GROUP BY status");
  out.users = Object.fromEntries(u.map((r) => [r.status, r.n]));
  const ob = await one(env, "SELECT count(*) AS n, min(at) AS oldest FROM outbox");
  out.outbox = { waiting: ob.n, oldest: age(ob.oldest) };
  if (ob.n > 200) bad("Очередь отправки растёт: " + ob.n);
  const sent = await one(env, "SELECT count(*) AS n FROM sent_v2");
  out.sent_rows = sent.n;
  out.samples = [...known].slice(0, 6).map((k) => ({ k, floor: floors?.map?.[k] ?? null, portals_lots: listed.portals?.[k] ?? null, fragment_lots: listed.fragment?.[k] ?? null }));
  return out;
}
