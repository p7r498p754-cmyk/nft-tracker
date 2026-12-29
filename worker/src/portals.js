// Read-only Portals Partners API client (GET only), same rules as the Python bot.
const BASE = "https://portal-market.com/partners";
export const PAGE = 20;
const MAX_OFFSET = 700;
const KINDS = new Set(["listing", "price_update", "purchase", "buy"]);

export const hasPortals = env => Boolean(env.PORTALS_API_KEY && env.PORTALS_API_KEY !== "disabled");
export class PortalsError extends Error {}

export class PlanUnavailable extends PortalsError {}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const num = (raw) => {
  if (raw === null || raw === undefined || typeof raw === "boolean") return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
};

const date = (raw) => {
  if (typeof raw !== "string") return null;
  const t = Date.parse(raw);
  return Number.isNaN(t) ? null : t;
};

// Portals sends `rarity_per_mille`, but the numbers match the percentages shown on Fragment (0.5, 1.5, 2…).
function rarity(nft, target) {
  if (!Array.isArray(nft.attributes)) return null;
  const a = nft.attributes.find((x) => x && String(x.type ?? "").toLowerCase() === target);
  const v = Number(a?.rarity_per_mille);
  return Number.isFinite(v) && v > 0 ? v : null;
}

function attr(nft, target) {
  if (Array.isArray(nft.attributes)) {
    for (const a of nft.attributes) {
      if (a && String(a.type ?? "").toLowerCase() === target) return String(a.value ?? "").trim().slice(0, 80);
    }
  }
  const flat = nft[target];
  return typeof flat === "string" || typeof flat === "number" ? String(flat).trim().slice(0, 80) : "";
}

function safeImage(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    const h = u.hostname.toLowerCase();
    return ["fragment.com", "portal-market.com", "portals.tg"].some((s) => h === s || h.endsWith("." + s)) ? raw : null;
  } catch {
    return null;
  }
}

export function parseEvent(action) {
  if (!action || typeof action !== "object" || !action.nft || typeof action.nft !== "object") return null;
  const nft = action.nft;
  const price = num(action.amount);
  const at = date(action.created_at);
  const kind = String(action.type ?? "");
  if (typeof nft.id !== "string" || !nft.id || price === null || at === null || !KINDS.has(kind) ||
      typeof nft.name !== "string" || !nft.name.trim()) return null;
  return {
    market: "portals", id: nft.id, name: nft.name.trim().slice(0, 120),
    model: attr(nft, "model"), backdrop: attr(nft, "backdrop"), symbol: attr(nft, "symbol"),
    price, at, type: kind === "buy" ? "purchase" : kind,
    serial: String(nft.external_collection_number ?? ""),
    number: String(nft.external_collection_number ?? nft.tg_id ?? "").slice(0, 20),
    photo: safeImage(nft.photo_url),
    rarity: { model: rarity(nft, "model"), backdrop: rarity(nft, "backdrop"), symbol: rarity(nft, "symbol") },
  };
}

export class Portals {
  constructor(env, { gap = Number(env.PORTALS_GAP ?? 1150) } = {}) {
    this.key = hasPortals(env) ? env.PORTALS_API_KEY : null;
    this.gap = gap;
    this.last = 0;
    this.truncated = false;
  }

  async get(endpoint, query = {}) {
    if (!this.key) throw new PlanUnavailable("Portals отключён. Ключ API не задан.");
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) for (const x of Array.isArray(v) ? v : [v]) qs.append(k, String(x));
    const url = `${BASE}${endpoint}${qs.size ? "?" + qs : ""}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      const wait = this.gap - (Date.now() - this.last);
      if (wait > 0) await sleep(wait);
      this.last = Date.now();
      let res;
      try {
        res = await fetch(url, { redirect: "error", headers: { accept: "application/json", authorization: "partners " + this.key,
                                            "user-agent": "NFTTracker-Worker/1 (read-only monitor)" } });
      } catch {
        if (attempt === 2) throw new PortalsError("Portals: сеть недоступна");
        await sleep(1000 * 2 ** attempt);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        if (attempt === 2) throw new PortalsError(`Portals: HTTP ${res.status} (лимит или сбой сервера)`);
        await sleep(2000 * 2 ** attempt);
        continue;
      }
      if (res.status === 403) {
        const body = (await res.text().catch(() => "")).slice(0, 300).toLowerCase();
        if (body.includes("partner_free_plan_conditions")) throw new PlanUnavailable("Portals недоступен. Проверьте условия бесплатного тарифа в Partner API.");
        if (body.includes("1010") || body.includes("cloudflare")) {
          throw new PortalsError("Portals: Cloudflare блокирует этот сервер (403/1010). Обход не используется; нужно разрешение от Portals");
        }
        throw new PortalsError("Portals: HTTP 403, ключ отклонён или нет доступа");
      }
      if (res.status === 401) throw new PortalsError("Portals: HTTP 401, ключ отклонён или нет доступа");
      if (!res.ok) throw new PortalsError(`Portals: HTTP ${res.status}`);
      let data;
      try {
        data = await res.json();
      } catch {
        throw new PortalsError("Portals: некорректный ответ");
      }
      if (!data || typeof data !== "object" || Array.isArray(data)) throw new PortalsError("Portals: неожиданная форма ответа");
      return data;
    }
    throw new PortalsError("Portals: неизвестная ошибка");
  }

  async events(actions, { pages = 3, since = null } = {}) {
    const out = [];
    this.truncated = false;
    let reached = false;
    for (let i = 0; i < Math.min(pages, MAX_OFFSET / PAGE + 1); i++) {
      const data = await this.get("/market/actions/", {
        action_types: actions, limit: PAGE, offset: i * PAGE, sort_by: "created_at desc" });
      const batch = data.actions;
      if (!Array.isArray(batch)) throw new PortalsError("Portals: в ответе нет списка actions");
      for (const raw of batch) {
        const ev = parseEvent(raw);
        if (ev) out.push(ev);
        else if (raw && actions.includes(raw.type)) throw new PortalsError("Portals: запись ленты не распознана; нужна проверка формата API");
      }
      const times = batch.map((r) => date(r?.created_at)).filter((t) => t !== null);
      if (batch.length < PAGE || (since !== null && times.length && Math.min(...times) <= since)) {
        reached = true;
        break;
      }
    }
    if (since !== null && !reached) this.truncated = true;
    const seen = new Set();
    return out.filter((e) => {
      const k = `${e.id}|${e.type}|${e.at}|${e.price}`;
      return seen.has(k) ? false : (seen.add(k), true);
    });
  }

  // Floor price of every collection, keyed by short name (e.g. "plushpepe").
  async floors() {
    const data = await this.get("/collections/floors");
    const out = {};
    for (const [k, v] of Object.entries(data.floorPrices ?? {})) { const n = num(v); if (n) out[k] = n; }
    return out;
  }

  purchases(pages = 2) {
    return this.events(["buy"], { pages }).then((r) => r.filter((e) => e.type === "purchase"));
  }

  listings(pages, since) {
    return this.events(["listing", "price_update"], { pages, since }).then(
      (r) => r.filter((e) => e.type === "listing" || e.type === "price_update"));
  }

  // Photo and number of one gift by id (any status). Best effort: null if Portals does not return it.
  async details(id) {
    try {
      const data = await this.get("/nfts/search", { ids: [id], limit: 1 });
      const n = Array.isArray(data.results) ? data.results.find((r) => r && r.id === id) : null;
      if (!n) return null;
      return { photo: safeImage(n.photo_url), number: String(n.external_collection_number ?? n.tg_id ?? "").slice(0, 20) };
    } catch {
      return null;
    }
  }

  // One GET /nfts/search for up to 20 gifts: is each still listed at exactly this price?
  async verify(events) {
    const result = new Map();
    for (let i = 0; i < events.length; i += PAGE) {
      const batch = events.slice(i, i + PAGE);
      const ids = [...new Set(batch.map((e) => e.id))];
      const data = await this.get("/nfts/search", { ids, status: "listed", limit: ids.length });
      if (!Array.isArray(data.results)) throw new PortalsError("Portals: неверный формат ответа /nfts/search");
      const current = new Map();
      for (const n of data.results) if (n && ids.includes(n.id) && n.status === "listed") current.set(n.id, num(n.price));
      for (const e of batch) result.set(`${e.id}|${e.price}`, current.get(e.id) === e.price);
    }
    return result;
  }
}
