import { test } from "node:test";
import assert from "node:assert/strict";
import { cardText } from "../src/card.js";

const ev = { market: "portals", name: "Plush Pepe", price: 10, at: 1 };
test("card shows the price in dollars next to stars", () => {
  const t = cardText(ev, { rates: { gram_rub: 100, star_rub: 1 }, usd_rub: 80 });
  assert.match(t, /≈1 000 ⭐ · 💵 ≈\$12\.5 USD\)/);
});
test("card has no dollar price without a USD rate", () => {
  assert.doesNotMatch(cardText(ev, { rates: { gram_rub: 100, star_rub: 1 } }), /\$/);
});
