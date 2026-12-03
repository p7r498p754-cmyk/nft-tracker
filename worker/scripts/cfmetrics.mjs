// Real Cloudflare usage of the Worker and D1 for the last 24 hours (numbers only: this repository is public).
// Needs CLOUDFLARE_API_TOKEN (with Account Analytics: Read) and CLOUDFLARE_ACCOUNT_ID.
const token = process.env.CLOUDFLARE_API_TOKEN, account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) { console.error("Нужны CLOUDFLARE_API_TOKEN и CLOUDFLARE_ACCOUNT_ID"); process.exit(1); }
const hours = Number(process.env.HOURS) > 0 ? Number(process.env.HOURS) : 24;      // window: the last N hours (workflow input)
const to = new Date(), from = new Date(to - hours * 3600e3);
const gql = async (query) => {
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ query }) });
  return res.json();
};
const range = `datetime_geq: "${from.toISOString()}", datetime_leq: "${to.toISOString()}"`;
const w = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { workersInvocationsAdaptive(limit: 60, filter: {${range}}) {
  dimensions { scriptName status eventType } sum { requests errors subrequests } quantiles { cpuTimeP50 cpuTimeP90 cpuTimeP99 cpuTimeP999 wallTimeP50 wallTimeP99 } } } } }`);
if (w.errors) console.log("Worker: нет доступа к метрикам:", JSON.stringify(w.errors.map((e) => e.message)));
else for (const r of w.data.viewer.accounts[0].workersInvocationsAdaptive) console.log("worker", r.dimensions.scriptName, r.dimensions.status, r.dimensions.eventType, JSON.stringify(r.sum), "CPU мкс:", JSON.stringify(r.quantiles));
const d = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { d1AnalyticsAdaptiveGroups(limit: 20, filter: {${range.replace(/datetime/g, "datetime")}}) {
  dimensions { databaseId } sum { readQueries writeQueries rowsRead rowsWritten } } } } }`);
if (d.errors) console.log("D1: нет доступа к метрикам:", JSON.stringify(d.errors.map((e) => e.message)));
else for (const r of d.data.viewer.accounts[0].d1AnalyticsAdaptiveGroups) console.log("d1", JSON.stringify(r.sum), "(лимиты в сутки: чтение 5 000 000, запись 100 000)");

// Hour by hour: shows whether the daily write budget is eaten steadily or in bursts (e.g. after a deploy).
const h = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { d1AnalyticsAdaptiveGroups(limit: 500, filter: {${range}}, orderBy: [datetimeHour_ASC]) {
  dimensions { databaseId datetimeHour } sum { rowsRead rowsWritten writeQueries } } } } }`);
if (h.errors) console.log("D1 по часам: ошибка:", JSON.stringify(h.errors.map((e) => e.message)));
else {
  const rows = h.data.viewer.accounts[0].d1AnalyticsAdaptiveGroups;
  console.log("D1 по часам: строк", rows.length);
  const total = new Map(); for (const r of rows) total.set(r.dimensions.databaseId, (total.get(r.dimensions.databaseId) ?? 0) + r.sum.rowsWritten);
  const top = [...total].sort((a, b) => b[1] - a[1])[0]?.[0];
  for (const r of rows.filter((r) => r.dimensions.databaseId === top)) console.log("hour", r.dimensions.datetimeHour.slice(5, 13), "записано", r.sum.rowsWritten, "запросов записи", r.sum.writeQueries, "прочитано", r.sum.rowsRead);
}

// Which SQL statements write the most rows (top 15 of the busiest database): the place to save writes.
const qy = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { d1QueriesAdaptiveGroups(limit: 15, filter: {${range}}, orderBy: [sum_rowsWritten_DESC]) {
  count dimensions { query databaseId } sum { rowsWritten rowsRead } } } } }`);
if (qy.errors) console.log("D1 запросы: ошибка:", JSON.stringify(qy.errors.map((e) => e.message)));
else for (const r of qy.data.viewer.accounts[0].d1QueriesAdaptiveGroups) console.log("sql записано", r.sum.rowsWritten, "вызовов", r.count, "прочитано", r.sum.rowsRead, "|", String(r.dimensions.query).replace(/\s+/g, " ").slice(0, 140));

// Which statements read the most rows (daily read budget: 5 000 000).
const rd = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { d1QueriesAdaptiveGroups(limit: 8, filter: {${range}}, orderBy: [sum_rowsRead_DESC]) {
  count dimensions { query } sum { rowsWritten rowsRead } } } } }`);
if (rd.errors) console.log("D1 чтение: ошибка:", JSON.stringify(rd.errors.map((e) => e.message)));
else for (const r of rd.data.viewer.accounts[0].d1QueriesAdaptiveGroups) console.log("read строк", r.sum.rowsRead, "вызовов", r.count, "|", String(r.dimensions.query).replace(/\s+/g, " ").slice(0, 140));
