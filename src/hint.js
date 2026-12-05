// Which neighbour of the secret a hint gives. Pure, so it can be tested without Semantle's server.

/**
 * `a` and `b` look like spellings of one word ("shallow"/"shallowness", "run"/"running", "happy"/"happiness",
 * "love"/"loving", "happy"/"unhappy"), so one gives the other away. Words that merely start alike ("stop"/"store",
 * "transport"/"transfer") are not.
 */
export function isVariant(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let p = 0;
  while (p < short.length && short[p] === long[p]) p++;
  return (
    (p === short.length && short.length >= 3)          // one starts with the other: run/running
    || (short.length >= 5 && p >= short.length - 1)  // all but its last letter: happy/happiness
    || (p === short.length - 1 && short.endsWith("e") && "aiy".includes(long[p]))  // a dropped e: love/loving
    || p >= 6                                        // a long stem: conserve/conservation
    || (short.length >= 5 && long.includes(short))   // inside the other: happy/unhappy
  );
}

/**
 * The hint for players whose best rank is `best`, from the secret's neighbours `near` ({word, rank}):
 * Semantle's own hint `theirs` if it is one of them and closer than `best`, else the nearest one a third of
 * the way to the word. Both skip spellings of the secret; with only spellings that far, the nearest other word still
 * closer than `best`, and a spelling only when nothing else will do. Undefined if none.
 */
export function chooseHint(near, theirs, best, secret) {
  const target = Math.min(999, best + Math.max(1, Math.ceil((999 - best) / 3)));
  const pick = (list) => list.find((n) => n.word === theirs && n.rank > best)
    ?? list.filter((n) => n.rank >= target).sort((a, b) => a.rank - b.rank)[0];
  const others = near.filter((n) => !isVariant(n.word, secret));
  return pick(others) ?? others.filter((n) => n.rank > best).sort((a, b) => b.rank - a.rank)[0] ?? pick(near);
}
