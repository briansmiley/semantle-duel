import { test } from "node:test";
import assert from "node:assert/strict";
import { Duel, DuelError, tally } from "../src/duel.js";

const S = { score: 10, rank: null };
const WIN = { score: 100, rank: 1000 };

/** A race on "apple" between a, b and c (more with `ids`), started and past its countdown. Returns the duel and a clock. */
function race(ids = ["a", "b", "c"], collab = false) {
  let t = 1000;
  const d = new Duel("d1", { number: null, secret: "apple" }, t);
  d.collab = collab;
  for (const id of ids) d.join(id, id.toUpperCase(), t);
  d.start(t);
  t += 5000;
  return { d, at: () => (t += 1000) };
}
const words = (view, id) => view.players.find((p) => p.id === id).guesses.map((g) => g.word);

test("joining forces shares the team's words both ways, but not with those racing alone", () => {
  const { d, at } = race();
  d.guess("a", "pear", S, at());
  d.guess("b", "plum", S, at());
  d.guess("c", "fig", S, at());
  d.joinTeam("a", at());
  // a team of one shares nothing new
  assert.deepEqual(words(d.viewFor("b", at()), "a"), [null]);
  d.joinTeam("b", at());
  assert.deepEqual(words(d.viewFor("b", at()), "a"), ["pear"]);
  assert.deepEqual(words(d.viewFor("a", at()), "b"), ["plum"]);
  assert.deepEqual(words(d.viewFor("c", at()), "a"), [null]);
  assert.deepEqual(words(d.viewFor("a", at()), "c"), [null]);
  // the team's words are taken for each member; c's own list is its own
  assert.equal(d.refusal("b", "pear", at()), "already guessed");
  assert.equal(d.refusal("c", "pear", at()), null);
  const v = d.viewFor("a", at());
  assert.deepEqual(v.players.map((p) => p.team), [0, 0, null]);
});

test("a find finishes the whole team at one moment; the rest race on and can make another team", () => {
  const { d, at } = race(["a", "b", "c", "e"]);
  d.joinTeam("a", at());
  d.joinTeam("b", at());
  const t = at();
  d.guess("b", "apple", WIN, t);
  assert.deepEqual(d.players.get("a").finish, { at: t, found: true });
  assert.equal(d.status(at()), "playing");
  // a and b are done: joining now starts a new team, which doesn't see theirs
  d.joinTeam("c", at());
  d.joinTeam("e", at());
  assert.equal(d.players.get("c").team, 1);
  d.guess("c", "kiwi", S, at());
  assert.equal(d.refusal("e", "kiwi", at()), "already guessed");
  assert.equal(d.refusal("e", "pear", at()), null);
  assert.throws(() => d.giveUp("c", at()), DuelError);
  d.askGiveUp("c", true, at());
  assert.equal(d.players.get("e").finish, null);
  d.askGiveUp("e", true, at());
  assert.equal(d.status(at()), "over");
});

test("a team's give-up is a vote of its members only", () => {
  const { d, at } = race();
  d.joinTeam("a", at());
  d.joinTeam("b", at());
  assert.throws(() => d.askGiveUp("c", true, at()), DuelError);  // racing alone: just gives up
  d.askGiveUp("a", true, at());
  assert.equal(d.players.get("a").finish, null);
  d.askGiveUp("b", true, at());
  assert.equal(d.players.get("a").finish?.found, false);
  assert.equal(d.players.get("c").finish, null);
});

test("joining is once, and only while racing", () => {
  const { d, at } = race();
  d.joinTeam("a", at());
  const when = d.players.get("a").teamAt;
  d.joinTeam("a", at());
  assert.equal(d.players.get("a").teamAt, when);
  d.giveUp("c", at());
  assert.throws(() => d.joinTeam("c", at()), DuelError);
  const co = race(["a", "b"], true).d;
  assert.throws(() => co.joinTeam("a", Date.now()), DuelError);
});

test("a hint goes once to a team's list, and to each one racing alone", () => {
  const { d, at } = race();
  d.joinTeam("a", at());
  d.joinTeam("b", at());
  d.giveHint("tree", S, at());
  const all = [...d.players.values()].flatMap((p) => p.guesses.filter((g) => g.hint).map((g) => p.id));
  assert.equal(all.filter((id) => id === "a" || id === "b").length, 1);
  assert.equal(all.filter((id) => id === "c").length, 1);
});

test("co-op rounds play as one team, as before", () => {
  const { d, at } = race(["a", "b"], true);
  d.guess("a", "pear", S, at());
  assert.deepEqual(words(d.viewFor("b", at()), "a"), ["pear"]);
  assert.equal(d.refusal("b", "pear", at()), "already guessed");
  d.guess("b", "apple", WIN, at());
  assert.equal(d.status(at()), "over");
  const old = Duel.fromJSON(JSON.parse(JSON.stringify(d)));
  assert.equal(old.teamOf(old.players.get("a")), 0);
  assert.equal(tally([d], at()).together, 1);
});

test("the record: a team shares its place, ties within itself, and each member gets a first find's win", () => {
  const { d, at } = race();
  d.joinTeam("a", at());
  d.joinTeam("b", at());
  d.guess("b", "apple", WIN, at());
  d.guess("c", "apple", WIN, at());
  const r = tally([d], at());
  assert.equal(r.players.a.wins, 1);
  assert.equal(r.players.b.wins, 1);
  assert.equal(r.players.b.teamWins, 1);
  assert.equal(r.players.c.wins, 0);
  assert.equal(r.h2h["a|b"], undefined);
  assert.deepEqual(r.h2h["a|c"], [1, 0]);
  assert.deepEqual(r.h2h["b|c"], [1, 0]);
  assert.equal(r.past[0].winner.id, "b");
  assert.deepEqual(r.past[0].winner.with.map((p) => p.id), ["a"]);
});

test("a race nobody teamed up in keeps its record", () => {
  const { d, at } = race();
  d.guess("b", "apple", WIN, at());
  d.guess("a", "apple", WIN, at());
  d.giveUp("c", at());
  const r = tally([d], at());
  assert.equal(r.players.b.wins, 1);
  assert.equal(r.players.b.teamWins, 0);
  assert.deepEqual(r.h2h["a|b"], [0, 1]);
  assert.deepEqual(r.past[0].winner.with, []);
});
