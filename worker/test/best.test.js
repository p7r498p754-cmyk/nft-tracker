import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { makeEnv, NOW, OWNER } from "./helpers.js";
import { miniApp } from "../src/miniapp.js";
import { rank, seasonOf } from "../src/best.js";
import { kvSetJson } from "../src/db.js";

const DAY = 86400e3;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const days = (k, meds, n = 3, end = NOW) => meds.map((m, i) => ({ k, day: iso(end - (meds.length - 1 - i) * DAY), med: m, sales_n: n }));

test("seasons: gifts rise before the holiday and drop after it", () => {
  const dec = Date.parse("2026-12-07T12:00:00Z");
  const s = seasonOf("Pet Snake", dec);
  assert.equal(s.name, "Новый год"); assert.ok(s.s > 0.5 && s.days > 20);
  assert.ok(seasonOf("Pet Snake", Date.parse("2026-12-31T12:00:00Z")).s < 0);                  // the peak itself: time to sell
  assert.ok(seasonOf("Pet Snake", Date.parse("2027-01-05T12:00:00Z")).s < 0);                  // after the holiday
  assert.equal(seasonOf("Plush Pepe", dec), null);                                              // not a seasonal gift
  assert.equal(seasonOf("Witch Hat", Date.parse("2026-12-07T12:00:00Z")), null);                // Halloween is far away
  assert.ok(seasonOf("Witch Hat", Date.parse("2026-10-10T12:00:00Z")).s > 0);
});

test("ranking: cheap + rising + liquid + seasonal first; thin or overpriced ones are left out", () => {
  const dec = Date.parse("2026-12-07T12:00:00Z");
  const rows = [
    ...days("petsnake", [10, 10, 10, 10, 10, 10, 10, 10, 11, 11, 11, 12, 12, 12], 4, dec),
    ...days("plushpepe", [100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100], 4, dec),
    ...days("toybear", [5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5], 0, dec),                     // no sales: excluded
    ...days("snowglobe", [20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20, 20], 4, dec),
  ];
  const floors = { petsnake: 10, plushpepe: 130, toybear: 5, snowglobe: 20 };
  const r = rank(rows, floors, ["Pet Snake", "Plush Pepe", "Toy Bear", "Snow Globe"], {}, dec);
  assert.equal(r[0].name, "Pet Snake");
  assert.ok(r[0].profit > 3 && r[0].target > r[0].floor);
  assert.ok(r[0].why.some((w) => /Новый год/.test(w)));
  assert.ok(!r.some((x) => x.name === "Plush Pepe" || x.name === "Toy Bear"));
});

const init = (env, uid) => {
  const p = new URLSearchParams({ auth_date: String(Math.floor(NOW / 1000)), query_id: "q", user: JSON.stringify({ id: uid }) });
  const text = [...p.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  p.set("hash", createHmac("sha256", createHmac("sha256", "WebAppData").update(env.TELEGRAM_BOT_TOKEN).digest()).update(text).digest("hex"));
  return p.toString();
};
test("/api/best is PREMIUM only", async () => {
  const env = makeEnv({ CATALOG: { collections: ["Pet Snake"], allBackdrops: [], backdropsBy: {}, symbols: {}, models: {} } });
  await kvSetJson(env, "best", { at: NOW, items: [] });
  const get = async (uid) => { const r = await miniApp(new Request("https://w.example/api/best", { headers: { "x-init-data": init(env, uid) } }), env, NOW); return r.status; };
  assert.equal(await get(555), 403);
  assert.equal(await get(OWNER), 200);
});

test("seasons are learned from the bot's own history and shown with the real past growth", async () => {
  const { learnSeasons } = await import("../src/best.js");
  const meds = []; for (let d = -60; d <= 0; d++) meds.push({ k: "santahat", day: iso(Date.parse("2026-01-01T00:00:00Z") + d * DAY), med: d < -45 ? 10 : 10 + (d + 45) * 0.2 });
  const st = learnSeasons(meds, Date.parse("2026-12-07T12:00:00Z"));
  assert.equal(st.ny.santahat.year, 2026);
  assert.ok(st.ny.santahat.pct > 70 && st.ny.santahat.pct < 95);
  const dec = Date.parse("2026-12-07T12:00:00Z");
  const r = rank(days("santahat", Array(14).fill(10), 4, dec), { santahat: 10 }, ["Santa Hat"], {}, dec, 12, st);
  assert.match(r[0].why[0], /в 2026 г\. за этот период: \+\d/);
  assert.ok(r[0].profit > 50);
});
