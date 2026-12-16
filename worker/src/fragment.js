// Fragment: newest fixed-price gift listings from the public page (read-only, no login, no private API).
const LIST_URL = "https://fragment.com/gifts?sort=listed&filter=sale";
const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; NFTTracker/1 read-only monitor)", accept: "text/html" };

const decode = (s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const text = (html) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

// Pure: HTML of the list page -> events. Auctions and sold items are skipped.
export function parseList(html, now = Date.now()) {
  const out = [];
  for (const m of html.matchAll(/<a\s[^>]*class="[^"]*tm-grid-item[^"]*"[^>]*>[\s\S]*?<\/a>/g)) {
    const block = m[0];
    if (!block.includes("tm-status-avail")) continue;                       // only "For sale"
    const openingTag = block.slice(0, block.indexOf(">") + 1);
    const href = openingTag.match(/\shref="\/gift\/([a-z0-9_]+)-([1-9]\d*)(?:[?#][^"]*)?"/i);
    const name = block.match(/class="item-name">([^<]+)</);
    // The price cell is `tm-grid-item-value tm-value ...` (not the `...-values` container) and must start with a digit.
    const price = block.match(/class="tm-grid-item-value tm-value[^"]*"[^>]*>\s*(\d[\d.,\s]*?)\s*</);
    if (!href || !name || !price) continue;
    const value = Number(price[1].replace(/[,\s]/g, ""));
    if (!Number.isFinite(value) || value <= 0) continue;
    const [, slug, number] = href;
    out.push({
      market: "fragment", id: `${slug}-${number}`, name: decode(name[1]).trim(), number, price: value,
      model: "", backdrop: "", symbol: "", at: now, type: "listing", enriched: false,
      photo: `https://nft.fragment.com/gift/${slug}-${number}.medium.jpg`,
      link: `https://fragment.com/gift/${slug}-${number}`,
    });
  }
  return out;
}

// Pure: gift page -> attributes. Real markup:
// <div class="table-cell">Model</div></td><td><div class="table-cell"><div class="table-cell-value tm-value">
//   <a class="table-cell-value-link">Skeleton</a> <span class="tm-rarity"> 3% </span>
export function parseAttributes(html) {
  const out = {};
  for (const [key, label] of [["model", "Model"], ["backdrop", "Backdrop"], ["symbol", "Symbol"]]) {
    const row = html.match(new RegExp(`<div class="table-cell">${label}</div>\\s*</td>\\s*<td>[\\s\\S]{0,500}?table-cell-value-link">([^<]+)<([\\s\\S]{0,120})`));
    if (!row) continue;
    out[key] = decode(row[1]).trim().slice(0, 80);
    const r = row[2].match(/tm-rarity">\s*([\d.]+)\s*%/);
    if (r) (out.rarity ??= {})[key] = Number(r[1]);
  }
  return out;
}

// Short, secret-free description of an unexpected answer, shown in /status to diagnose blocks or format changes.
export function describe(res, html) {
  const title = html.match(/<title[^>]*>([^<]{0,80})/i)?.[1]?.trim() ?? "нет";
  const body = text(html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")).slice(0, 140);
  const server = res.headers?.get?.("server") ?? "";
  return `[HTTP ${res.status}, ${html.length} байт, сервер: ${server || "?"}, лотов-блоков: ${(html.match(/tm-grid-item/g) ?? []).length}, заголовок: «${title}», начало: «${body}»]`;
}

export async function listings(now = Date.now()) {
  let res;
  try {
    res = await fetch(LIST_URL, { headers: HEADERS });
  } catch {
    throw new Error("Fragment: сеть недоступна");
  }
  if (!res.ok) throw new Error(`Fragment: HTTP ${res.status}`);
  const html = await res.text();
  const events = parseList(html, now);
  if (!events.length) throw new Error(`Fragment: на странице не найдено ни одного лота. ${describe(res, html)}`);
  return events;
}

export async function enrich(ev) {
  try {
    const res = await fetch(ev.link, { headers: HEADERS });
    if (!res.ok) return false;
    Object.assign(ev, parseAttributes(await res.text()), { enriched: true });
    return true;
  } catch {
    return false;
  }
}
