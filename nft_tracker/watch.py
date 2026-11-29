"""Filter alerts: «🎯 Подарок найден» for every fresh listing matching an owner filter.

A filter is a collection name (or «*» for any) plus optional model, backdrop,
symbol and maximum price. Each listing is verified (still listed at that
price) before the card is sent, and a gift is announced once per price.
"""
from __future__ import annotations

import html
import json
import secrets
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation

from .storage import Storage, iso
from .telegram import TelegramClient, TelegramError, fmt_price
from .valuation import MarketEvent

KEY = "watch_filters"
MAX_FILTERS = 20
MAX_PER_CYCLE = 25          # protects the chat from floods after a broad filter
FIELDS = {"модель": "model", "model": "model", "фон": "backdrop", "backdrop": "backdrop",
          "узор": "symbol", "символ": "symbol", "symbol": "symbol", "до": "max", "max": "max"}
MARKET_URL = "https://t.me/portals"
USAGE = ("Добавить фильтр:\n<code>/watch Plush Pepe</code>\n"
         "<code>/watch Plush Pepe | модель Pepe with Heart | фон Dusty Rose | узор Coconut | до 150</code>\n"
         "<code>/watch * | до 5</code> — любая коллекция дешевле 5\n"
         "Названия пишутся так же, как на Portals (обычно по-английски). Регистр не важен.")


def filters(store: Storage) -> list[dict]:
    try:
        value = json.loads(store.get(KEY, "[]") or "[]")
    except json.JSONDecodeError:
        return []
    return value if isinstance(value, list) else []


def _save(store: Storage, items: list[dict]) -> None:
    store.set(KEY, json.dumps(items, ensure_ascii=False))


def parse(text: str) -> dict:
    """'Plush Pepe | модель X | до 150' -> filter dict. Raises ValueError with a user message."""
    parts = [p.strip() for p in text.replace(";", "|").split("|") if p.strip()]
    if not parts:
        raise ValueError("Укажите коллекцию или «*».")
    name = parts[0][:64]
    item: dict = {"id": secrets.token_hex(3), "name": "" if name == "*" else name}
    for part in parts[1:]:
        word, _, value = part.partition(" ")
        field = FIELDS.get(word.casefold())
        value = value.strip()
        if not field or not value:
            raise ValueError(f"Не понял «{html.escape(part[:40])}». Поля: модель, фон, узор, до.")
        if field == "max":
            try:
                number = Decimal(value.replace(",", "."))
            except InvalidOperation:
                raise ValueError("После «до» нужно число.") from None
            if not number.is_finite() or number <= 0:
                raise ValueError("После «до» нужно положительное число.")
            item["max"] = str(number)
        else:
            item[field] = value[:64]
    if not item["name"] and "max" not in item and not any(k in item for k in ("model", "backdrop", "symbol")):
        raise ValueError("Фильтр «*» без условий присылал бы каждый лот. Добавьте хотя бы «до цена».")
    return item


def add(store: Storage, text: str) -> str:
    items = filters(store)
    if len(items) >= MAX_FILTERS:
        return f"Можно сохранить до {MAX_FILTERS} фильтров. Удалите лишние в /watch."
    try:
        item = parse(text)
    except ValueError as e:
        return f"⚠️ {e}\n\n{USAGE}"
    items.append(item)
    _save(store, items)
    return "✅ Фильтр сохранён: " + describe(item) + "\nНовые подходящие лоты придут при ближайшей проверке."


def remove(store: Storage, fid: str) -> None:
    _save(store, [f for f in filters(store) if f.get("id") != fid])


def describe(item: dict) -> str:
    bits = [f"<b>{html.escape(item.get('name') or 'любая коллекция')}</b>"]
    for field, label in (("model", "модель"), ("backdrop", "фон"), ("symbol", "узор")):
        if item.get(field):
            bits.append(f"{label} {html.escape(item[field])}")
    if item.get("max"):
        bits.append(f"до {html.escape(item['max'])}")
    if item.get("discount"):
        bits.append(f"скидка от {int(item['discount'])}%")
    if item.get("market", "portals") != "portals":
        bits.append(MARKETS.get(item["market"], item["market"]))
    return " · ".join(bits)


def menu(store: Storage) -> tuple[str, list]:
    items = filters(store)
    if items:
        lines = ["🎯 <b>Ваши фильтры</b>", ""] + [f"{i}. {describe(f)}" for i, f in enumerate(items, 1)]
        kb = [[{"text": f"❌ Удалить {i}", "callback_data": "watch:del:" + f["id"]}] for i, f in enumerate(items, 1)]
    else:
        lines, kb = ["🎯 <b>Фильтров пока нет</b>"], []
    lines += ["", "Нажмите «➕ Новый фильтр» или добавьте текстом:", USAGE]
    return "\n".join(lines), [[{"text": "➕ Новый фильтр", "callback_data": "wf:home"}]] + kb + \
        [[{"text": "⬅️ Меню", "callback_data": "menu:main"}]]


def matches(event: MarketEvent, item: dict, sales=None, now=None, margin=Decimal("10")) -> bool:
    if item.get("market", "portals") != event.market:
        return False
    for field, attr in (("name", "name"), ("model", "model"), ("backdrop", "backdrop"), ("symbol", "symbol")):
        want = (item.get(field) or "").strip().casefold()
        if want and getattr(event, attr).strip().casefold() != want:
            return False
    if item.get("max") and event.price > Decimal(item["max"]):
        return False
    if item.get("discount"):
        from .valuation import evaluate
        if sales is None or evaluate(event, sales, int(item["discount"]), now, margin) is None:
            return False
    return True


def card(event: MarketEvent, unit: str) -> str:
    number = f" #{html.escape(event.number)}" if event.number else ""
    return "\n".join([
        "🎯 <b>Подарок найден</b>",
        f"<b>{html.escape(event.name)}</b>{number}",
        f"<b>{html.escape(fmt_price(event.price, unit))}</b>",
        "",
        f"🎨 Фон: {html.escape(event.backdrop or '—')}",
        f"🧩 Модель: {html.escape(event.model or '—')}",
        f"🔹 Узор: {html.escape(event.symbol or '—')}",
        f"🏪 Маркет: {'Portals' if event.market == 'portals' else html.escape(event.market)}",
    ])


def keyboard(event: MarketEvent) -> list:
    return [[{"text": "Открыть на Portals ↗", "url": event.link or MARKET_URL}],
            [{"text": "⚙️ Изменить фильтр", "callback_data": "watch:menu"}]]


def run(cfg, store: Storage, tg: TelegramClient, portals, listings: list[MarketEvent], now: datetime,
        user_key: str, chat: int) -> tuple[int, str | None]:
    """Send cards for fresh matching listings. Returns (sent, error)."""
    learn(store, list(listings) + store.sales())   # sales history fills the catalog immediately
    items = filters(store)
    if not items or not chat:
        return 0, None
    sales = store.sales() if any(f.get("discount") for f in items) else None
    max_age = timedelta(minutes=cfg.max_event_age_min)
    found: dict[str, MarketEvent] = {}
    for ev in sorted(listings, key=lambda e: e.event_time):
        if now - ev.event_time > max_age or ev.event_time > now + timedelta(minutes=5):
            continue
        sid = f"watch:{ev.market}:{ev.gift_id}:{format(ev.price.normalize(), 'f')}"
        if sid in found or store.was_sent(user_key, sid) or not any(matches(ev, f, sales, now, cfg.model_extra_margin) for f in items):
            continue
        found[sid] = ev
    if not found:
        return 0, None
    pending = list(found.items())[:MAX_PER_CYCLE]
    verified: dict = {}
    verify_many = getattr(portals, "verify_many", None)
    try:
        for i in range(0, len(pending), 20):
            batch = [ev for _, ev in pending[i:i + 20]]
            if callable(verify_many):
                verified.update(verify_many(batch))
            else:
                verified.update({(e.gift_id, e.price): portals.still_listed_at(e) for e in batch})
    except Exception as e:  # noqa: BLE001 - fail closed, retry next cycle
        return 0, f"Проверка лотов для фильтров: {e}"
    sent, error = 0, None
    for sid, ev in pending:
        if not verified.get((ev.gift_id, ev.price)):
            continue
        text, kb = card(ev, cfg.price_unit), keyboard(ev)
        try:
            if ev.photo_url:
                try:
                    tg.send_photo(chat, ev.photo_url, text, kb)
                except TelegramError as e:
                    if e.code != 400:
                        raise
                    tg.send(chat, text, kb)
            else:
                tg.send(chat, text, kb)
        except TelegramError as e:
            error = str(e)
            if e.code is None:          # unknown outcome: never risk a duplicate
                store.mark_sent(user_key, sid, now)
            break
        store.mark_sent(user_key, sid, now)
        sent += 1
    return sent, error


# --- button editor --------------------------------------------------------------
DRAFT = "watch_draft"
PAGE = 12
KINDS = {"nft": ("name", "🎁 НФТ", "коллекцию"), "bd": ("backdrop", "🎨 Фон", "фон"),
         "sym": ("symbol", "🔹 Узор", "узор")}
DISCOUNTS = (10, 20, 30, 40, 50, 60)
MARKETS = {"portals": "Portals", "telegram": "Telegram Маркет", "fragment": "Fragment"}
AVAILABLE_MARKETS = {"portals"}
CATALOG_SCHEMA = """CREATE TABLE IF NOT EXISTS watch_catalog (
  kind TEXT NOT NULL, collection TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (kind, collection, value));"""


def learn(store: Storage, events) -> None:
    """Remember collection/backdrop/symbol names seen on the market."""
    store.db.executescript(CATALOG_SCHEMA)
    rows = []
    for e in events:
        name = (e.name or "").strip()
        if not name or name.casefold() == "unknown":
            continue
        rows.append(("nft", "", name))
        for kind, value in (("bd", e.backdrop), ("sym", e.symbol)):
            if value and value.strip():
                rows.append((kind, name, value.strip()))
    with store.db:
        store.db.executemany("INSERT OR IGNORE INTO watch_catalog VALUES (?,?,?)", rows)


def options(store: Storage, kind: str, collection: str = "") -> list[str]:
    store.db.executescript(CATALOG_SCHEMA)
    if kind == "nft":
        names = {r[0] for r in store.db.execute("SELECT value FROM watch_catalog WHERE kind='nft'")}
        for row in store.get_json("price_catalog").get("rows", []):
            if isinstance(row, dict) and isinstance(row.get("name"), str):
                names.add(row["name"])
    elif collection:
        names = {r[0] for r in store.db.execute(
            "SELECT value FROM watch_catalog WHERE kind=? AND lower(collection)=lower(?)", (kind, collection))}
    else:
        names = {r[0] for r in store.db.execute("SELECT value FROM watch_catalog WHERE kind=?", (kind,))}
    return sorted(names, key=str.casefold)


def draft(store: Storage) -> dict:
    value = store.get_json(DRAFT)
    value.setdefault("market", "portals")
    return value


def _set_draft(store: Storage, value: dict) -> None:
    store.set(DRAFT, json.dumps(value, ensure_ascii=False))


def editor(store: Storage) -> tuple[str, list]:
    d = draft(store)
    rows = [
        ("🎁 НФТ", d.get("name") or "любая коллекция"),
        ("🎨 Фон", d.get("backdrop") or "любой"),
        ("🔹 Узор", d.get("symbol") or "любой"),
        ("📉 Скидка", f"от {d['discount']}%" if d.get("discount") else "не важна"),
        ("🏪 Маркет", MARKETS.get(d.get("market", "portals"), "Portals")),
    ]
    text = "🎯 <b>Новый фильтр</b>\n\n" + "\n".join(f"{k}: <b>{html.escape(str(v))}</b>" for k, v in rows)
    if d.get("max"):
        text += f"\n💰 Цена: до <b>{html.escape(d['max'])}</b>"
    text += ("\n\nВыберите условия кнопками и нажмите «Сохранить». Скидка считается к медиане недавних продаж "
             "такой же модели; если продаж мало, лот со скидкой-фильтром не придёт.")
    kb = [[{"text": "🎁 НФТ", "callback_data": "wf:list:nft:0"}, {"text": "🎨 Фон", "callback_data": "wf:list:bd:0"},
           {"text": "🔹 Узор", "callback_data": "wf:list:sym:0"}],
          [{"text": "📉 Скидка", "callback_data": "wf:disc"}, {"text": "🏪 Маркет", "callback_data": "wf:mkt"}],
          [{"text": "✅ Сохранить фильтр", "callback_data": "wf:save"}, {"text": "♻️ Сбросить", "callback_data": "wf:reset"}],
          [{"text": "📋 Мои фильтры", "callback_data": "watch:menu"}]]
    return text, kb


def _picker(store: Storage, kind: str, page: int) -> tuple[str, list]:
    field, title, what = KINDS[kind]
    collection = draft(store).get("name", "") if kind == "sym" else ""
    values = options(store, kind, collection)
    if kind == "sym" and not values and collection:
        values = options(store, kind)
    store.set("watch_list:" + kind, json.dumps(values, ensure_ascii=False))
    pages = max(1, -(-len(values) // PAGE))
    page = min(max(page, 0), pages - 1)
    chunk = values[page * PAGE:(page + 1) * PAGE]
    kb = [[{"text": f"Любой" if kind != "nft" else "Любая", "callback_data": f"wf:pick:{kind}:-1"}]]
    for i in range(0, len(chunk), 2):
        kb.append([{"text": v[:30], "callback_data": f"wf:pick:{kind}:{page * PAGE + i + j}"}
                   for j, v in enumerate(chunk[i:i + 2])])
    nav = []
    if page > 0:
        nav.append({"text": "◀️", "callback_data": f"wf:list:{kind}:{page - 1}"})
    nav.append({"text": f"{page + 1}/{pages}", "callback_data": f"wf:list:{kind}:{page}"})
    if page < pages - 1:
        nav.append({"text": "▶️", "callback_data": f"wf:list:{kind}:{page + 1}"})
    kb += [nav, [{"text": "⬅️ Назад", "callback_data": "wf:home"}]]
    note = f" для {html.escape(collection)}" if kind == "sym" and collection else ""
    text = f"{title}: выберите {what}{note}. Всего вариантов: {len(values)}."
    if kind != "nft":
        text += "\nСписок собран из продаж и объявлений Portals и пополняется с каждой проверкой."
    return text, kb


def on_callback(store: Storage, data: str) -> tuple[str, list] | None:
    """Handle wf:* buttons. Returns the screen to show."""
    parts = data.split(":")
    if data == "wf:home":
        return editor(store)
    if data == "wf:reset":
        store.set(DRAFT, "{}")
        return editor(store)
    if len(parts) == 4 and parts[1] == "list" and parts[2] in KINDS and parts[3].isdecimal():
        return _picker(store, parts[2], int(parts[3]))
    if len(parts) == 4 and parts[1] == "pick" and parts[2] in KINDS:
        kind, field = parts[2], KINDS[parts[2]][0]
        try:
            idx = int(parts[3])
            values = json.loads(store.get("watch_list:" + kind, "[]") or "[]")
            value = "" if idx < 0 else values[idx]
        except (ValueError, IndexError, json.JSONDecodeError):
            return editor(store)
        d = draft(store)
        if value:
            d[field] = value
        else:
            d.pop(field, None)
        if kind == "nft":
            d.pop("symbol", None)   # patterns differ between collections
        _set_draft(store, d)
        return editor(store)
    if data == "wf:disc":
        kb = [[{"text": "Не важна", "callback_data": "wf:d:0"}]] + [
            [{"text": f"от {v}%", "callback_data": f"wf:d:{v}"} for v in DISCOUNTS[i:i + 3]] for i in (0, 3)]
        return "📉 Минимальная скидка к рыночной оценке:", kb + [[{"text": "⬅️ Назад", "callback_data": "wf:home"}]]
    if len(parts) == 3 and parts[1] == "d" and parts[2].isdecimal():
        d = draft(store)
        if int(parts[2]) in DISCOUNTS:
            d["discount"] = int(parts[2])
        else:
            d.pop("discount", None)
        _set_draft(store, d)
        return editor(store)
    if data == "wf:mkt":
        kb = [[{"text": ("" if m in AVAILABLE_MARKETS else "⏳ ") + label, "callback_data": "wf:m:" + m}]
              for m, label in MARKETS.items()]
        return ("🏪 Маркет. Сейчас подключён Portals. Telegram Маркет и Fragment появятся позже.",
                kb + [[{"text": "⬅️ Назад", "callback_data": "wf:home"}]])
    if len(parts) == 3 and parts[1] == "m" and parts[2] in MARKETS:
        if parts[2] not in AVAILABLE_MARKETS:
            text, kb = editor(store)
            return f"⏳ {MARKETS[parts[2]]} пока не подключён.\n\n" + text, kb
        d = draft(store)
        d["market"] = parts[2]
        _set_draft(store, d)
        return editor(store)
    if data == "wf:save":
        d = draft(store)
        if not any(d.get(k) for k in ("name", "backdrop", "symbol", "discount", "max")):
            text, kb = editor(store)
            return "⚠️ Выберите хотя бы одно условие, иначе бот присылал бы каждый лот.\n\n" + text, kb
        items = filters(store)
        if len(items) >= MAX_FILTERS:
            return f"Можно сохранить до {MAX_FILTERS} фильтров. Удалите лишние.", menu(store)[1]
        item = {"id": secrets.token_hex(3), **{k: d[k] for k in ("name", "backdrop", "symbol", "discount", "max", "market") if d.get(k)}}
        items.append(item)
        _save(store, items)
        store.set(DRAFT, "{}")
        text, kb = menu(store)
        return "✅ Фильтр сохранён: " + describe(item) + "\n\n" + text, kb
    return None
