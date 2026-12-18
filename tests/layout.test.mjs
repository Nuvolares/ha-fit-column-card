import test from "node:test";
import assert from "node:assert/strict";
import { planLayout, availableHeight, withVisibility } from "../fit-column-card.js";

// Three sections, heading 40 px each.
const S = (key, natural, extra = {}) => ({ key, header: 40, natural, ...extra });
const modes = (plan) => Object.fromEntries(Object.entries(plan).map(([k, v]) => [k, v.mode]));

test("everything fits: all open, nothing scrolls", () => {
  const plan = planLayout(600, [S("a", 100), S("b", 150), S("c", 100)]);
  assert.deepEqual(modes(plan), { a: "full", b: "full", c: "full" });
});

test("too little room: top stays open, next scrolls, rest collapses", () => {
  // 120 for headings, 380 left: a takes 200, b gets the remaining 180 and scrolls, c collapses
  const plan = planLayout(500, [S("a", 200), S("b", 300), S("c", 100)]);
  assert.deepEqual(modes(plan), { a: "full", b: "capped", c: "collapsed" });
  assert.equal(plan.b.height, 180);
});

test("a section that will not fit even a little collapses; a smaller one below can still open", () => {
  // 120 headings, 230 left: a full (200) leaves 30 -> b (needs min 120) collapses, c (20) fits
  const plan = planLayout(350, [S("a", 200), S("b", 300), S("c", 20)]);
  assert.deepEqual(modes(plan), { a: "full", b: "collapsed", c: "full" });
});

test("opening a collapsed section collapses the lowest open ones to make room", () => {
  const before = planLayout(500, [S("a", 200), S("b", 300), S("c", 100)]);
  assert.equal(before.c.mode, "collapsed");
  const after = planLayout(500, [S("a", 200), S("b", 300), S("c", 100, { openedAt: 1 })]);
  // c first (100), then a (200), b gets the remaining 80 -> below min, collapses
  assert.deepEqual(modes(after), { a: "full", b: "collapsed", c: "full" });
});

test("a section the user opens scrolls inside itself when it is taller than the screen", () => {
  const plan = planLayout(400, [S("a", 200), S("b", 900, { openedAt: 1 })]);
  assert.equal(plan.b.mode, "capped");
  assert.equal(plan.b.height, 320); // 400 - 2 headings
  assert.equal(plan.a.mode, "collapsed");
});

test("the most recently opened section wins", () => {
  const plan = planLayout(400, [S("a", 300, { openedAt: 1 }), S("b", 300, { openedAt: 2 })]);
  assert.equal(plan.b.mode, "full");
  assert.equal(plan.a.mode, "collapsed");
});

test("a section the user closed stays closed and its room goes to the next", () => {
  // 120 headings, 440 left: a closed, b full (300), c gets the remaining 140 and scrolls
  const plan = planLayout(560, [S("a", 200, { userClosed: true }), S("b", 300), S("c", 200)]);
  assert.deepEqual(modes(plan), { a: "collapsed", b: "full", c: "capped" });
  assert.equal(plan.c.height, 140);
});

test("available height: on the first screen it is what is left below the column", () => {
  assert.equal(availableHeight({ viewport: 1000, top: 200, bottomMargin: 16 }), 784);
});

test("available height: a column below the first screen gets a screen of its own", () => {
  assert.equal(availableHeight({ viewport: 800, top: 1500, bottomMargin: 16, toolbar: 64 }), 720);
});

test("cards with visibility rules are wrapped in a conditional card", () => {
  const wrapped = withVisibility({ type: "tile", entity: "light.x", visibility: [{ condition: "user", users: ["u"] }] });
  assert.deepEqual(wrapped, { type: "conditional", conditions: [{ condition: "user", users: ["u"] }], card: { type: "tile", entity: "light.x" } });
  assert.deepEqual(withVisibility({ type: "tile" }), { type: "tile" });
});
