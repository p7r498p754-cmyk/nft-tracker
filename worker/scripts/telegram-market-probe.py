"""Read listings from one or more collections through a local Telegram user session."""
import argparse
import asyncio
import json
import os
import re
import time
from telethon.sessions import StringSession
from urllib.request import Request, urlopen
from getpass import getpass
from pathlib import Path

from telethon import TelegramClient, errors, functions, types
from urllib.error import URLError


def listing(gift):
    return {
        "slug": gift.slug,
        "number": gift.num,
        "collection": gift.title,
        "stars": [amount.amount for amount in gift.resell_amount or []
                  if isinstance(amount, types.StarsAmount)],
        "url": f"https://t.me/nft/{gift.slug}",
    }


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug", nargs="*")
    parser.add_argument("--once", action="store_true", help="Run one cloud scan")
    parser.add_argument("--auto", action="store_true", help="Follow named Telegram Market filters from the Worker")
    parser.add_argument("--more-collections", action="store_true", help="Ask for extra gift links")
    parser.add_argument("--publish-url", help="HTTPS Worker endpoint /api/telegram-market")
    args = parser.parse_args()
    if args.auto and not args.publish_url:
        parser.error("--auto requires --publish-url")
    if args.publish_url and not args.publish_url.startswith("https://"):
        parser.error("--publish-url must use HTTPS")
    if args.once:
        if not args.auto:
            parser.error("--once requires --auto")
        config = json.loads(os.environ["NFT_MARKET_CONFIG"])
        client = TelegramClient(StringSession(config["session"]), int(config["api_id"]),
                                config["api_hash"], flood_sleep_threshold=0)
        await client.connect()
        try:
            if not await client.is_user_authorized():
                raise SystemExit("Telegram session expired")
            await follow_filters(client, args.publish_url, config["secret"], once=True)
        finally:
            await client.disconnect()
        return
    if not args.auto and not args.slug:
        parser.error("Provide a gift slug or use --auto")
    secret = getpass("Worker Telegram Market secret: ") if args.publish_url else None
    api_id = int(input("Telegram API ID: ").strip())
    api_hash = getpass("Telegram API hash: ")
    session_dir = Path.home() / ".nft-tracker"
    session_dir.mkdir(mode=0o700, exist_ok=True)
    async with TelegramClient(str(session_dir / "market-probe"), api_id, api_hash) as client:
        if args.auto:
            await follow_filters(client, args.publish_url, secret)
            return
        slugs = args.slug
        if args.more_collections:
            slugs += input("Extra gift links or slugs (space-separated, Enter to skip): ").split()
        gifts = {}
        for slug in slugs:
            slug = slug.rstrip("/").rsplit("/", 1)[-1]
            response = await client(functions.payments.GetUniqueStarGiftRequest(slug=slug))
            gifts.setdefault(response.gift.gift_id, response.gift)
        if args.publish_url:
            while True:
                for gift in gifts.values():
                    try:
                        await publish_collection(client, gift, args.publish_url, secret)
                    except errors.FloodWaitError as error:
                        await asyncio.sleep(error.seconds)
                    except (URLError, TimeoutError) as error:
                        print(f"{gift.title}: {error}", flush=True)
                    await asyncio.sleep(90 / len(gifts))
        for gift in gifts.values():
            resale = await client(functions.payments.GetResaleStarGiftsRequest(
                gift_id=gift.gift_id, offset="", limit=20, sort_by_price=True, stars_only=True,
            ))
            print(json.dumps({
                "requested": listing(gift),
                "collection_listings": [listing(item) for item in resale.gifts
                                        if isinstance(item, types.StarGiftUnique)],
            }, ensure_ascii=False, indent=2))


def key(name):
    return re.sub("[^a-z0-9]", "", name.casefold())


def pack(item, name, targeted=False):
    if not isinstance(item, types.StarGiftUnique):
        return None
    data = listing(item)
    if not data["stars"] or key(item.title) != key(name):
        return None
    row = dict(slug=item.slug, collection=name, stars=data["stars"][0], targeted=targeted)
    for trait in item.attributes:
        for cls, field in [(types.StarGiftAttributeModel, "model"),
                           (types.StarGiftAttributeBackdrop, "backdrop"),
                           (types.StarGiftAttributePattern, "symbol")]:
            if isinstance(trait, cls):
                row[field] = trait.name
    return row


async def publish_collection(client, gift, url, secret, name=None, exact=(), featured=False):
    name = name or gift.title
    gift_id = gift.id if isinstance(gift, types.StarGift) else gift.gift_id
    rows = {}
    # Recently changed listings drive alerts. A second page supplies the public low-price shelf.
    for cheap in ([False, True] if featured else [False]):
        result = await client(functions.payments.GetResaleStarGiftsRequest(
            gift_id=gift_id, offset="", limit=12 if cheap else 50,
            sort_by_price=cheap, stars_only=True,
        ))
        for item in result.gifts:
            row = pack(item, name)
            if row:
                row["floor_sample"] = cheap
                rows[item.num] = row
    # Look up selected serials outside both pages. Rotate bounded work between cloud passes.
    missing = [int(n) for n in exact if str(n).isdigit() and int(n) not in rows]
    if missing:
        start = (int(time.time() // 600) * 8) % len(missing)
        for number in (missing[start:] + missing[:start])[:8]:
            slug = re.sub("[^A-Za-z0-9]", "", gift.title) + "-" + str(number)
            try:
                response = await client(functions.payments.GetUniqueStarGiftRequest(slug=slug))
            except errors.BadRequestError:
                continue
            item = response.gift
            if (getattr(item, "gift_id", None) != gift_id or item.num != number
                    or getattr(item, "resale_ton_only", False)):
                continue
            row = pack(item, name, targeted=True)
            if row:
                rows[number] = row
    print(json.dumps(post(url, secret, {"action": "snapshot", "collection": name,
                                       "rows": list(rows.values())})), flush=True)


def post(url, secret, payload):
    request = Request(url, data=json.dumps(payload).encode(), headers={
        "Authorization": "Bearer " + secret, "Content-Type": "application/json",
        "User-Agent": "NFT-Tracker-Collector/1.0",
    })
    with urlopen(request, timeout=30) as reply:
        return json.load(reply)


async def follow_filters(client, url, secret, once=False):
    catalog = {}
    refresh_at = 0
    loop = asyncio.get_running_loop()
    while True:
        try:
            if loop.time() >= refresh_at:
                result = await client(functions.payments.GetStarGiftsRequest(hash=0))
                catalog = {key(gift.title): gift for gift in result.gifts
                           if isinstance(gift, types.StarGift) and gift.title}
                refresh_at = loop.time() + 3600
            targets = post(url, secret, {"action": "collections", "featured": True,
                                         "catalog": [gift.title for gift in catalog.values()]})
            featured = targets.get("featured", [])
            names = list(dict.fromkeys(targets["collections"] + featured))
            if once and names:
                # A large number of watches must not starve the end of the alphabet.
                offset = (int(time.time() // 600) * 31) % len(names)
                names = (names[offset:] + names[:offset])[:45]
            for name in names:
                gift = catalog.get(key(name))
                if gift:
                    await publish_collection(client, gift, url, secret, name,
                                             targets.get("exact", {}).get(name, []), name in featured or name in targets.get("discounts", []))
                    await asyncio.sleep(3 if once else max(3, 90 / len(names)))
                else:
                    print("Collection not found in Telegram catalog", flush=True)
            if once:
                return
            if not any(key(name) in catalog for name in names):
                await asyncio.sleep(90)
        except errors.FloodWaitError as error:
            if once:
                raise SystemExit(f"Telegram requested a pause of {error.seconds} seconds") from None
            await asyncio.sleep(max(3, error.seconds))
        except (URLError, TimeoutError) as error:
            if once:
                raise SystemExit(f"Worker connection: {error}") from None
            print(f"Worker connection: {error}. Retrying in 90 seconds.", flush=True)
            await asyncio.sleep(90)


if __name__ == "__main__":
    asyncio.run(main())
