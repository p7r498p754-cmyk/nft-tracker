// Real Cloudflare usage of the Worker and D1 for the last 24 hours (numbers only: this repository is public).
// Needs CLOUDFLARE_API_TOKEN (with Account Analytics: Read) and CLOUDFLARE_ACCOUNT_ID.
const token = process.env.CLOUDFLARE_API_TOKEN, account = process.env.CLOUDFLARE_ACCOUNT_ID;
if (!token || !account) { console.error("Нужны CLOUDFLARE_API_TOKEN и CLOUDFLARE_ACCOUNT_ID"); process.exit(1); }
const to = new Date(), from = new Date(to - 24 * 3600e3);
const gql = async (query) => {
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ query }) });
  return res.json();
};
const range = `datetime_geq: "${from.toISOString()}", datetime_leq: "${to.toISOString()}"`;
const w = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { workersInvocationsAdaptive(limit: 20, filter: {${range}}) {
  dimensions { scriptName status } sum { requests errors subrequests } quantiles { cpuTimeP50 cpuTimeP90 cpuTimeP99 cpuTimeP999 wallTimeP50 wallTimeP99 } } } } }`);
if (w.errors) console.log("Worker: нет доступа к метрикам:", JSON.stringify(w.errors.map((e) => e.message)));
else for (const r of w.data.viewer.accounts[0].workersInvocationsAdaptive) console.log("worker", r.dimensions.scriptName, r.dimensions.status, JSON.stringify(r.sum), "CPU мкс:", JSON.stringify(r.quantiles));
const d = await gql(`{ viewer { accounts(filter: {accountTag: "${account}"}) { d1AnalyticsAdaptiveGroups(limit: 20, filter: {${range.replace(/datetime/g, "datetime")}}) {
  dimensions { databaseId } sum { readQueries writeQueries rowsRead rowsWritten } } } } }`);
if (d.errors) console.log("D1: нет доступа к метрикам:", JSON.stringify(d.errors.map((e) => e.message)));
else for (const r of d.data.viewer.accounts[0].d1AnalyticsAdaptiveGroups) console.log("d1", JSON.stringify(r.sum), "(лимиты в сутки: чтение 5 000 000, запись 100 000)");
