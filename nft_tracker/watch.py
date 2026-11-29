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
    return " · ".join(bits)


def menu(store: Storage) -> tuple[str, list]:
    items = filters(store)
    if items:
        lines = ["🎯 <b>Ваши фильтры</b>", ""] + [f"{i}. {describe(f)}" for i, f in enumerate(items, 1)]
        kb = [[{"text": f"❌ Удалить {i}", "callback_data": "watch:del:" + f["id"]}] for i, f in enumerate(items, 1)]
    else:
        lines, kb = ["🎯 <b>Фильтров пока нет</b>"], []
    lines += ["", USAGE]
    return "\n".join(lines), kb + [[{"text": "⬅️ Меню", "callback_data": "menu:main"}]]


def matches(event: MarketEvent, item: dict) -> bool:
    for field, attr in (("name", "name"), ("model", "model"), ("backdrop", "backdrop"), ("symbol", "symbol")):
        want = (item.get(field) or "").strip().casefold()
        if want and getattr(event, attr).strip().casefold() != want:
            return False
    if item.get("max") and event.price > Decimal(item["max"]):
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
    items = filters(store)
    if not items or not chat:
        return 0, None
    max_age = timedelta(minutes=cfg.max_event_age_min)
    found: dict[str, MarketEvent] = {}
    for ev in sorted(listings, key=lambda e: e.event_time):
        if now - ev.event_time > max_age or ev.event_time > now + timedelta(minutes=5):
            continue
        sid = f"watch:{ev.market}:{ev.gift_id}:{format(ev.price.normalize(), 'f')}"
        if sid in found or store.was_sent(user_key, sid) or not any(matches(ev, f) for f in items):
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
