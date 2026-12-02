// Kestrel Ridge Grand Prix — deterministic randomness.
// One file, one job: every die roll in the game comes from a seeded stream,
// so a screenshot pose and a replay play out exactly the same way twice.
'use strict';

/** Mulberry32: a small fast seeded PRNG with a full 32-bit period. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A named stream of rolls: range, pick, shuffle, jitter. */
function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    /** Uniform float in [min, max). */
    range(min, max) {
      return min + (max - min) * next();
    },
    /** Uniform integer in [min, max]. */
    int(min, max) {
      return Math.floor(min + (max + 1 - min) * next());
    },
    /** One element of an array, uniformly. */
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    /** Small centred wobble: range(-amount, amount). */
    jitter(amount) {
      return (next() * 2 - 1) * amount;
    },
  };
}
