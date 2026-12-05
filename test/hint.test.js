import { test } from "node:test";
import assert from "node:assert/strict";
import { isVariant, chooseHint } from "../src/hint.js";

test("spellings of one word are variants", () => {
  for (const [a, b] of [
    ["shallow", "shallowness"], ["shallow", "shallower"], ["shallowly", "shallow"],
    ["run", "running"], ["happy", "happiness"], ["happy", "unhappy"], ["beauty", "beautiful"],
    ["conserve", "conservation"], ["love", "loving"], ["make", "making"], ["use", "usage"],
    ["Shallow", "SHALLOWNESS"],
  ]) assert.ok(isVariant(a, b), `${a} / ${b}`);
});

test("words that merely start alike are not", () => {
  for (const [a, b] of [
    ["shallow", "deep"], ["stop", "store"], ["transport", "transfer"], ["understand", "underground"],
    ["able", "table"], ["art", "start"], ["shallow", "sharp"], ["care", "carpet"],
  ]) assert.ok(!isVariant(a, b), `${a} / ${b}`);
});

const near = [
  { word: "shallowness", rank: 990 },
  { word: "deep", rank: 980 },
  { word: "shallower", rank: 700 },
  { word: "murky", rank: 690 },
  { word: "puddle", rank: 400 },
];
const word = (n) => n?.word;

test("Semantle's hint is taken when it is not a variant and is closer than the best", () => {
  assert.equal(word(chooseHint(near, "deep", 500, "shallow")), "deep");
  // not closer than the best: the rank target instead
  assert.equal(word(chooseHint(near, "puddle", 500, "shallow")), "murky");
});

test("Semantle's hint is skipped when it is a variant, for the nearest other word past the target", () => {
  // best 500: target 667; shallower (700) is past it too, but murky (690) is nearer and not a variant
  assert.equal(word(chooseHint(near, "shallowness", 500, "shallow")), "murky");
  // with no Semantle hint, the same
  assert.equal(word(chooseHint(near, null, 500, "shallow")), "murky");
  // best 950: target 967; only deep is past it and not a variant
  assert.equal(word(chooseHint(near, "shallowness", 950, "shallow")), "deep");
});

test("with only variants past the target, the nearest other word closer than the best", () => {
  // best 975: target 983; only shallowness (990) is past it, but deep (980) still beats the best
  assert.equal(word(chooseHint(near, null, 975, "shallow")), "deep");
  assert.equal(word(chooseHint(near, "shallowness", 975, "shallow")), "deep");
});

test("a variant only when nothing else qualifies", () => {
  const variants = near.filter((n) => isVariant(n.word, "shallow"));
  assert.equal(word(chooseHint(variants, "shallowness", 500, "shallow")), "shallowness");
  assert.equal(word(chooseHint(variants, null, 500, "shallow")), "shallower");
  // best 985: target 990; only a variant is past it
  assert.equal(word(chooseHint(near, null, 985, "shallow")), "shallowness");
});

test("no hint when nothing is past the target", () => {
  assert.equal(chooseHint(near, null, 995, "shallow"), undefined);
});
