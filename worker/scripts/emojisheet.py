# Read-only helper: downloads the thumbnails of the two emoji sets and draws numbered contact sheets (to look at the pictures).
import os, json, io, time, urllib.request
from PIL import Image, ImageDraw
tok = os.environ["TELEGRAM_BOT_TOKEN"]
def retry(fn):
    for i in range(6):
        try: return fn()
        except Exception:
            if i == 5: raise
            time.sleep(3 * (i + 1))
def call(m, **kw):
    q = "&".join(f"{k}={v}" for k, v in kw.items())
    return retry(lambda: json.load(urllib.request.urlopen(f"https://api.telegram.org/bot{tok}/{m}?{q}")))["result"]
os.makedirs("sheets", exist_ok=True)
for name in ["gifts_emoji_by_gifts_changes_bot", "st_icons_v2c_by_salesbot"]:
    st = call("getStickerSet", name=name)["stickers"]
    thumbs = []
    for s in st:
        t = s.get("thumbnail") or s.get("thumb")
        path = call("getFile", file_id=t["file_id"])["file_path"]
        data = retry(lambda: urllib.request.urlopen(f"https://api.telegram.org/file/bot{tok}/" + path).read())
        thumbs.append(Image.open(io.BytesIO(data)).convert("RGBA"))
    per, cols, cell = 40, 8, 130
    for part in range(0, len(thumbs), per):
        chunk = thumbs[part:part + per]
        rows = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * cell, rows * (cell + 16)), (40, 40, 48, 255))
        d = ImageDraw.Draw(sheet)
        for i, im in enumerate(chunk):
            im = im.resize((cell - 10, cell - 10))
            x, y = (i % cols) * cell, (i // cols) * (cell + 16)
            sheet.paste(im, (x + 5, y + 16), im)
            d.text((x + 6, y + 2), str(part + i), fill=(255, 255, 0, 255))
        sheet.convert("RGB").save(f"sheets/{name[:5]}_{part:03d}.png")
print("ok")
