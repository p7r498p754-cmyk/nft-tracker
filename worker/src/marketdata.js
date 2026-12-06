// Exchange market data for the "Курсы" tab. CoinGecko/Coinpaprika refuse Worker traffic and any single exchange may block Cloudflare's
// addresses (Binance answered 403), so each job tries several public exchanges in turn and uses the first that answers.
export const TOP = [["BTC", "Bitcoin"], ["ETH", "Ethereum"], ["BNB", "BNB"], ["XRP", "XRP"], ["SOL", "Solana"], ["TRX", "TRON"], ["DOGE", "Dogecoin"], ["ADA", "Cardano"], ["TON", "Toncoin"],
  ["AVAX", "Avalanche"], ["LINK", "Chainlink"], ["SHIB", "Shiba Inu"], ["DOT", "Polkadot"], ["BCH", "Bitcoin Cash"], ["LTC", "Litecoin"], ["NEAR", "NEAR Protocol"], ["UNI", "Uniswap"],
  ["ICP", "Internet Computer"], ["APT", "Aptos"], ["XLM", "Stellar"], ["ETC", "Ethereum Classic"], ["ATOM", "Cosmos"], ["FIL", "Filecoin"], ["ARB", "Arbitrum"], ["OP", "Optimism"],
  ["INJ", "Injective"], ["HBAR", "Hedera"], ["SUI", "Sui"], ["PEPE", "Pepe"], ["AAVE", "Aave"], ["POL", "Polygon"], ["ALGO", "Algorand"], ["VET", "VeChain"], ["NOT", "Notcoin"], ["DOGS", "Dogs"], ["TAO", "Bittensor"]];
export const coinLogo = (sym) => `https://assets.coincap.io/assets/icons/${sym.toLowerCase()}@2x.png`;
// A source that answered 429 (too many requests) or 403 (blocked) is left alone for a while: no point spending the ~50 outgoing requests
// of an invocation on it, and hammering a rate-limited API only prolongs the ban. The pause lives in this isolate's memory (best effort).
const cooldown = new Map();
export const resetCooldowns = () => cooldown.clear();
const get = async (url, name) => {
  const until = cooldown.get(name) ?? 0;
  if (Date.now() < until) throw new Error(`${name} на паузе после отказа`);
  const res = await fetch(url, { headers: { accept: "application/json", "user-agent": "Mozilla/5.0 (compatible; nft-tracker)" } });
  if (!res.ok) {
    if (res.status === 429 || res.status === 403) {
      const wait = Number(res.headers?.get?.("retry-after")) > 0 ? Math.min(Number(res.headers.get("retry-after")), 600) * 1000 : res.status === 429 ? 3 * 60e3 : 15 * 60e3;
      cooldown.set(name, Date.now() + wait);
    }
    throw new Error(`${name} HTTP ${res.status}`);
  }
  return res.json();
};
const round2 = (n) => Math.round(n * 100) / 100;
// Toncoin was renamed GRAM and exchanges list it under either ticker.
export const TICKERS = { TON: ["TON", "GRAM"], GRAM: ["GRAM", "TON"], STARS: ["GRAM", "TON"] };
const rowsFrom = (quotes) => TOP.map(([sym, name]) => { const q = quotes.get(sym) ?? (sym === "TON" ? quotes.get("GRAM") : undefined); return q && q.usd > 0 ? { sym, name, usd: q.usd, chg: Number.isFinite(q.chg) ? round2(q.chg) : null, img: coinLogo(sym) } : null; }).filter(Boolean);

// ---- current prices: one request each, 24h change included ----
export const exchangeCoins = [
  async () => {
    const q = new Map();
    const data = await get(`https://data-api.binance.vision/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(TOP.map(([s]) => s + "USDT")))}`, "Binance");
    if (!Array.isArray(data)) throw new Error("Binance: ответ не список");
    for (const t of data) q.set(String(t?.symbol).replace(/USDT$/, ""), { usd: Number(t?.lastPrice), chg: Number(t?.priceChangePercent) });
    return rowsFrom(q);
  },
  async () => {
    const data = await get("https://www.okx.com/api/v5/market/tickers?instType=SPOT", "OKX");
    if (!Array.isArray(data?.data)) throw new Error("OKX: нет данных");
    const q = new Map();
    for (const t of data.data) if (String(t?.instId).endsWith("-USDT")) { const last = Number(t.last), open = Number(t.open24h); q.set(t.instId.slice(0, -5), { usd: last, chg: open > 0 ? (last / open - 1) * 100 : NaN }); }
    return rowsFrom(q);
  },
  async () => {
    const data = await get("https://api.kucoin.com/api/v1/market/allTickers", "KuCoin");
    if (!Array.isArray(data?.data?.ticker)) throw new Error("KuCoin: нет данных");
    const q = new Map();
    for (const t of data.data.ticker) if (String(t?.symbol).endsWith("-USDT")) q.set(t.symbol.slice(0, -5), { usd: Number(t.last), chg: Number(t.changeRate) * 100 });
    return rowsFrom(q);
  },
];

// ---- candles for the chart: [[ms, close, open, high, low], ...] oldest first (older code reads only the first two) ----
export const COIN_PERIODS = {             // candle size and count per period; ttl in seconds
  "1d": { ms: 900e3, count: 96, ttl: 120, bn: "15m", okx: "15m", kc: "15min" , gt: "15m", mx: "15m", by: "15" },
  "7d": { ms: 3600e3, count: 168, ttl: 600, bn: "1h", okx: "1H", kc: "1hour" , gt: "1h", mx: "60m", by: "60" },
  "1m": { ms: 4 * 3600e3, count: 180, ttl: 1800, bn: "4h", okx: "4H", kc: "4hour" , gt: "4h", mx: "4h", by: "240" },
  "1y": { ms: 86400e3, count: 300, ttl: 3600, bn: "1d", okx: "1D", kc: "1day" , gt: "1d", mx: "1d", by: "D" },
  all: { ms: 7 * 86400e3, count: 300, ttl: 6 * 3600, bn: "1w", okx: "1W", kc: "1week" , gt: "7d", mx: "1W", by: "W" },
  // candle sizes of the chart's timeframe row (like a trading app): 1 min … 1 day
  t1: { ms: 60e3, count: 90, ttl: 30, bn: "1m", okx: "1m", kc: "1min", gt: "1m", mx: "1m", by: "1" },
  t5: { ms: 300e3, count: 90, ttl: 60, bn: "5m", okx: "5m", kc: "5min", gt: "5m", mx: "5m", by: "5" },
  t15: { ms: 900e3, count: 90, ttl: 120, bn: "15m", okx: "15m", kc: "15min", gt: "15m", mx: "15m", by: "15" },
  t60: { ms: 3600e3, count: 90, ttl: 300, bn: "1h", okx: "1H", kc: "1hour", gt: "1h", mx: "60m", by: "60" },
  t240: { ms: 4 * 3600e3, count: 90, ttl: 900, bn: "4h", okx: "4H", kc: "4hour", gt: "4h", mx: "4h", by: "240" },
  t1440: { ms: 86400e3, count: 90, ttl: 1800, bn: "1d", okx: "1D", kc: "1day", gt: "1d", mx: "1d", by: "D" },
};
const ascending = (pts) => pts.filter((p) => p[0] > 0 && p[1] > 0).sort((a, b) => a[0] - b[0]);
export const candleSources = [
  async (sym, c) => {
    const d = await get(`https://data-api.binance.vision/api/v3/klines?symbol=${sym}USDT&interval=${c.bn}&limit=${c.count}`, "Binance");
    if (!Array.isArray(d)) throw new Error("Binance: ответ не список");
    return ascending(d.map((k) => [Number(k[0]), Number(k[4]), Number(k[1]), Number(k[2]), Number(k[3])]));
  },
  async (sym, c) => {
    const d = await get(`https://www.okx.com/api/v5/market/candles?instId=${sym}-USDT&bar=${c.okx}&limit=${c.count}`, "OKX");
    if (!Array.isArray(d?.data)) throw new Error("OKX: " + String(d?.msg ?? "нет данных").slice(0, 60));
    return ascending(d.data.map((k) => [Number(k[0]), Number(k[4]), Number(k[1]), Number(k[2]), Number(k[3])]));
  },
  async (sym, c, now) => {
    const d = await get(`https://api.kucoin.com/api/v1/market/candles?type=${c.kc}&symbol=${sym}-USDT&startAt=${Math.floor((now - c.ms * c.count) / 1000)}&endAt=${Math.floor(now / 1000)}`, "KuCoin");
    if (!Array.isArray(d?.data)) throw new Error("KuCoin: " + String(d?.msg ?? "нет данных").slice(0, 60));
    return ascending(d.data.map((k) => [Number(k[0]) * 1000, Number(k[2]), Number(k[1]), Number(k[3]), Number(k[4])]));
  },
  async (sym, c) => {
    const d = await get(`https://api.gateio.ws/api/v4/spot/candlesticks?currency_pair=${sym}_USDT&interval=${c.gt}&limit=${c.count}`, "Gate.io");
    if (!Array.isArray(d)) throw new Error("Gate.io: нет данных");
    return ascending(d.map((k) => [Number(k[0]) * 1000, Number(k[2]), Number(k[5]), Number(k[3]), Number(k[4])]));
  },
  async (sym, c) => {
    const d = await get(`https://api.mexc.com/api/v3/klines?symbol=${sym}USDT&interval=${c.mx}&limit=${c.count}`, "MEXC");
    if (!Array.isArray(d)) throw new Error("MEXC: нет данных");
    return ascending(d.map((k) => [Number(k[0]), Number(k[4]), Number(k[1]), Number(k[2]), Number(k[3])]));
  },
  async (sym, c) => {
    const d = await get(`https://api.bybit.com/v5/market/kline?category=spot&symbol=${sym}USDT&interval=${c.by}&limit=${c.count}`, "Bybit");
    if (!Array.isArray(d?.result?.list)) throw new Error("Bybit: нет данных");
    return ascending(d.result.list.map((k) => [Number(k[0]), Number(k[4]), Number(k[1]), Number(k[2]), Number(k[3])]));
  },
];
