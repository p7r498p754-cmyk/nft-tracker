"""Read listings from one or more collections through a local Telegram user session."""
import argparse
import asyncio
import json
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
    parser.add_argument("slug", nargs="+")
    parser.add_argument("--more-collections", action="store_true", help="Ask for extra gift links")
    parser.add_argument("--publish-url", help="HTTPS Worker endpoint /api/telegram-market")
    args = parser.parse_args()
    if args.publish_url and not args.publish_url.startswith("https://"):
        parser.error("--publish-url must use HTTPS")
    secret = getpass("Worker Telegram Market secret: ") if args.publish_url else None
    api_id = int(input("Telegram API ID: ").strip())
    api_hash = getpass("Telegram API hash: ")
    session_dir = Path.home() / ".nft-tracker"
    session_dir.mkdir(mode=0o700, exist_ok=True)
    async with TelegramClient(str(session_dir / "market-probe"), api_id, api_hash) as client:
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


async def publish_collection(client, gift, url, secret):
    result = await client(functions.payments.GetResaleStarGiftsRequest(
        gift_id=gift.gift_id, offset="", limit=50, stars_only=True,
    ))
    rows = []
    for item in result.gifts:
        if not isinstance(item, types.StarGiftUnique):
            continue
        data = listing(item)
        if not data["stars"]:
            continue
        data["stars"] = data["stars"][0]
        for trait in item.attributes:
            for cls, key in [(types.StarGiftAttributeModel, "model"),
                             (types.StarGiftAttributeBackdrop, "backdrop"),
                             (types.StarGiftAttributePattern, "symbol")]:
                if isinstance(trait, cls):
                    data[key] = trait.name
        rows.append(data)
    request = Request(url, data=json.dumps(rows).encode(), headers={
        "Authorization": "Bearer " + secret, "Content-Type": "application/json",
    })
    with urlopen(request, timeout=30) as reply:
        print(reply.read().decode(), flush=True)

if __name__ == "__main__":
    asyncio.run(main())
