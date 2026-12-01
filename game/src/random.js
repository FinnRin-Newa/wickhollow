// A small seeded random source (mulberry32) plus the picking helpers the
// world generator uses. The same seed gives the same vale, which is what
// makes the screenshot scenes repeatable and the game fair to re-run.
export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max) from a random source. */
export function range(random, min, max) {
  return min + random() * (max - min);
}

/** An integer in [min, max] from a random source. */
export function pickInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** One element of a list, chosen uniformly. */
export function pickOne(random, list) {
  return list[Math.floor(random() * list.length)];
}
