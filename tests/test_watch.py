import unittest
from datetime import timedelta

from nft_tracker import monitor, watch
from nft_tracker.bot import handle_update
from nft_tracker.storage import Storage
from tests.helpers import NOW, OWNER, FakePortals, FakeTelegram, callback, ev, make_settings, message


def lot(price="125", gift="g1", minutes=5, **kw):
    kw.setdefault("model", "Pepe with Heart")
    kw.setdefault("backdrop", "Dusty Rose")
    kw.setdefault("symbol", "Coconut")
    return ev(price=price, gift_id=gift, when=NOW - timedelta(minutes=minutes), photo="https://cdn.example/p.png", **kw)


def setup(listings, filters=("Plush Pepe",), listed=True):
    cfg, store = make_settings(), Storage(":memory:")
    store.ensure_user("owner", None, 30, NOW)
    for f in filters:
        watch.add(store, f)
    return cfg, store, FakeTelegram(), FakePortals(listings=listings, listed=listed)


class Parse(unittest.TestCase):
    def test_full_filter(self):
        item = watch.parse("Plush Pepe | модель Pepe with Heart | фон Dusty Rose | узор Coconut | до 150,5")
        self.assertEqual((item["name"], item["model"], item["backdrop"], item["symbol"], item["max"]),
                         ("Plush Pepe", "Pepe with Heart", "Dusty Rose", "Coconut", "150.5"))

    def test_rejects_bad_input(self):
        for text in ("*", "Pepe | цвет красный", "Pepe | до abc", "Pepe | до -1"):
            with self.assertRaises(ValueError):
                watch.parse(text)

    def test_any_collection_with_price(self):
        self.assertEqual(watch.parse("* | до 5")["name"], "")


class Alerts(unittest.TestCase):
    def test_card_matches_mockup_and_is_sent_once(self):
        cfg, store, tg, pt = setup([lot()])
        rep = monitor.run_cycle(cfg, store, tg, pt, NOW)
        self.assertEqual(rep.found, 1)
        chat, photo, caption, kb = tg.photos[0]
        self.assertEqual(chat, OWNER)
        for part in ("🎯 <b>Подарок найден</b>", "<b>Plush Pepe</b> #42", "<b>125 GRAM</b>",
                     "Фон: Dusty Rose", "Модель: Pepe with Heart", "Узор: Coconut", "Маркет: Portals"):
            self.assertIn(part, caption)
        self.assertEqual(kb[0][0]["text"], "Открыть на Portals ↗")
        self.assertEqual(kb[1][0]["callback_data"], "watch:menu")
        monitor.run_cycle(cfg, store, tg, pt, NOW + timedelta(minutes=10))
        self.assertEqual(len(tg.photos), 1)

    def test_non_matching_and_too_expensive_skipped(self):
        cfg, store, tg, pt = setup([lot(name="Other"), lot("200", "g2")], filters=("Plush Pepe | до 150",))
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW).found, 0)

    def test_attribute_filter_case_insensitive(self):
        cfg, store, tg, pt = setup([lot(), lot(gift="g2", backdrop="Black")], filters=("plush pepe | фон dusty rose",))
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW).found, 1)

    def test_sold_lot_not_announced(self):
        cfg, store, tg, pt = setup([lot()], listed=False)
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW).found, 0)

    def test_old_lot_ignored_and_no_filters_means_nothing(self):
        cfg, store, tg, pt = setup([lot(minutes=600)])
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW).found, 0)
        cfg, store, tg, pt = setup([lot()], filters=())
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW).found, 0)

    def test_price_drop_of_same_gift_is_new_alert(self):
        cfg, store, tg, pt = setup([lot("125")])
        monitor.run_cycle(cfg, store, tg, pt, NOW)
        pt._l = [lot("110", minutes=1)]
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW + timedelta(minutes=5)).found, 1)

    def test_flood_is_capped(self):
        lots = [lot(gift=f"g{i}") for i in range(40)]
        cfg, store, tg, pt = setup(lots)
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW).found, watch.MAX_PER_CYCLE)
        self.assertEqual(monitor.run_cycle(cfg, store, tg, pt, NOW + timedelta(minutes=1)).found, 15)


class Commands(unittest.TestCase):
    def test_add_list_delete(self):
        cfg, store, tg = make_settings(), Storage(":memory:"), FakeTelegram()
        handle_update(cfg, store, tg, message("/watch Plush Pepe | до 150"), NOW)
        self.assertIn("Фильтр сохранён", tg.sent[-1][1])
        handle_update(cfg, store, tg, message("/watch", update_id=2), NOW)
        text, kb = tg.sent[-1][1], tg.sent[-1][2]
        self.assertIn("Plush Pepe</b> · до 150", text)
        fid = watch.filters(store)[0]["id"]
        self.assertEqual(kb[0][0]["callback_data"], "watch:del:" + fid)
        handle_update(cfg, store, tg, callback("watch:del:" + fid, update_id=3), NOW)
        self.assertEqual(watch.filters(store), [])

    def test_edit_button_opens_filters(self):
        cfg, store, tg = make_settings(), Storage(":memory:"), FakeTelegram()
        handle_update(cfg, store, tg, callback("watch:menu"), NOW)
        self.assertIn("Фильтров пока нет", tg.sent[-1][1])

    def test_strangers_cannot_edit_filters(self):
        cfg, store, tg = make_settings(), Storage(":memory:"), FakeTelegram()
        handle_update(cfg, store, tg, message("/watch Plush Pepe", chat=999), NOW)
        self.assertEqual(watch.filters(store), [])

    def test_bot_is_free(self):
        cfg, store, tg = make_settings(), Storage(":memory:"), FakeTelegram()
        handle_update(cfg, store, tg, message("/buy"), NOW)
        self.assertIn("бесплатный", tg.sent[-1][1])


if __name__ == "__main__":
    unittest.main()
