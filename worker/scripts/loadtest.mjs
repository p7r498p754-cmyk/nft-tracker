// Local load model: N active users, a stream of new Portals listings, the real scan + queue code on an in-memory D1 look-alike.
// Reports per invocation: D1 statements (free plan: 50 per invocation), outgoing requests (50), CPU time (10 ms on the free plan,
// node is only a rough proxy), and the queue: backlog, delay between "lot appeared" and "card sent", lost and duplicated cards.
// Usage: node scripts/loadtest.mjs [users ...]   (default 100 500 1000)
import { makeEnv, mockNetwork, action, fastPortals, NOW, OWNER } from "../test/helpers.js";
import { scan, scanFragment } from "../src/scan.js";
import { drain, backlog } from "../src/outbox.js";
import { drainOnly } from "../src/index.js";

const sizes = process.argv.slice(2).map(Number).filter(Boolean);
if (!sizes.length) sizes.push(100, 500, 1000);
const COLS = Array.from({ length: 40 }, (_, i) => "Gift " + i);
const CAT = { collections: COLS, allBackdrops: ["Amber", "Rose"], backdropsBy: {}, symbols: {}, models: {} };
const rnd = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * q))] ?? 0; };
const med = (a) => pct(a, .5);
async function run(n, { minutes = Number(process.env.MINUTES ?? 30), perMinute = 12 } = {}) {
  const r = rnd(n);
  const env = makeEnv({ CATALOG: CAT });
  await env.DB.prepare("INSERT OR REPLACE INTO kv VALUES ('user_cap_v2', ?)").bind(String(n + 10)).run();
  for (let u = 1; u <= n; u++) {
    const filters = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, k) => ({ id: `f${k}`, name: COLS[Math.floor(r() * COLS.length)], max: 50 + Math.floor(r() * 400), market: "portals" }));
    await env.DB.prepare("INSERT OR REPLACE INTO users(uid,status,created_at,data) VALUES (?, 'active', 0, ?)")
      .bind(1000 + u, JSON.stringify({ watch_filters: JSON.stringify(filters), digest: '{"on":false}' })).run();
  }
  const stat = { over: [], cpus: [], fetches: [], cycles: 0, maxQ: 0, sumQ: 0, maxFetch: 0, maxCpu: 0, sumCpu: 0, sent: 0, delays: [], dup: 0 };
  const seen = new Map();            // chat|text → count (a card sent twice to one person)
  const born = new Map();            // lot id → minute it appeared
  let t = NOW, lotNo = 0;
  for (let m = 0; m < minutes; m++) {
    t = NOW + m * 60e3;
    const lots = Array.from({ length: perMinute }, () => { const id = "L" + ++lotNo; born.set(lotNo, m);
      return action({ id, number: lotNo, name: COLS[Math.floor(r() * COLS.length)], price: String(20 + Math.floor(r() * 300)), minutesAgo: 0.5 }); });
    // the mock keeps Telegram calls in net.tgCalls; wrap to measure per-card delay and duplicates
    const net = mockNetwork({ listings: lots.map((a) => ({ ...a, created_at: new Date(t - 30e3).toISOString() })) });
    const base = globalThis.fetch;
    let external = 0;
    globalThis.fetch = async (url, init) => {
      external++;
      if (String(url).startsWith("https://api.telegram.org/") && String(url).endsWith("sendMessage")) {
        const p = JSON.parse(init.body); const key = p.chat_id + "|" + p.text;
        seen.set(key, (seen.get(key) ?? 0) + 1); if (seen.get(key) > 1) stat.dup++;
        const id = /#(\d+)/.exec(p.text); if (id) stat.delays.push(m - (born.get(Number(id[1])) ?? m));
        stat.sent++;
      }
      return base(url, init);
    };
    const portals = await fastPortals(env);
    for (const job of [() => scan(env, t, portals), ...(m % 2 ? [() => scanFragment(env, t, async () => [])] : [() => drainOnly(env, t)])]) {
      env.DB.meter.calls = 0; env.DB.meter.ms = 0; external = 0;
      const c0 = process.cpuUsage();
      const rep = await job();
      if (rep?.error) stat.errors = (stat.errors ?? 0) + 1;
      const u0 = process.cpuUsage(c0); const cpu = Math.max(0, (u0.user + u0.system) / 1000 - env.DB.meter.ms);     // Worker-side CPU: minus the SQLite stand-in
      stat.cycles++; const qn = env.DB.meter.calls; if (qn > 45) stat.over.push(`min${m}:${job.toString().slice(6, 26)}=${qn}`); stat.maxQ = Math.max(stat.maxQ, qn); stat.sumQ += qn;
      stat.maxFetch = Math.max(stat.maxFetch, external); stat.cpus.push(cpu); stat.fetches.push(external);
    }
    globalThis.fetch = base;
  }
  // let the queue finish, one drain per minute, to see how long the backlog takes to clear
  let extra = 0; const left0 = await backlog(env);
  while ((await backlog(env)) > 0 && extra < 600) { extra++; await drain(env, 25, NOW + (minutes + extra) * 60e3).catch(() => 0); }
  const d = stat.delays.sort((a, b) => a - b);
  return { users: n, invocations: stat.cycles, d1_per_invocation_avg: +(stat.sumQ / stat.cycles).toFixed(1), d1_per_invocation_max: stat.maxQ, d1_over_45: stat.over,
    cpu_ms_median: +med(stat.cpus.slice(4)).toFixed(1), cpu_ms_p95: +pct(stat.cpus.slice(4), .95).toFixed(1), external_requests_max: Math.max(...stat.fetches), cards_sent: stat.sent, backlog_after_run: left0,
    extra_minutes_to_clear: left0 ? extra : 0, delay_min_p50: d[Math.floor(d.length / 2)] ?? 0, delay_min_p95: d[Math.floor(d.length * .95)] ?? 0, duplicates: stat.dup, errors: stat.errors ?? 0 };
}
for (const n of sizes) console.log(JSON.stringify(await run(n)));
