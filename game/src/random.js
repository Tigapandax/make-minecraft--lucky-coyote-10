// Seeded randomness. Upfall never calls Math.random: the world, the sky and every decorative
// wobble come out of these two functions, so a seed always draws the same isles.

/** mulberry32: a small, fast 32-bit generator returning floats in [0, 1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stable hash of three integers (plus a salt) to a float in [0, 1). Used for per-block tints. */
export function hash3(x, y, z, salt) {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** A stable 2D value-noise sample in [0, 1] from the integer lattice, smoothed both ways. */
export function valueNoise2(x, z, salt) {
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fz = z - zi;
  const sx = fx * fx * (3 - 2 * fx);
  const sz = fz * fz * (3 - 2 * fz);
  const a = hash3(xi, zi, 0, salt);
  const b = hash3(xi + 1, zi, 0, salt);
  const c = hash3(xi, zi + 1, 0, salt);
  const d = hash3(xi + 1, zi + 1, 0, salt);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sz;
}

/** Two octaves of value noise, in [0, 1]. */
export function fbm2(x, z, salt) {
  return valueNoise2(x, z, salt) * 0.65 + valueNoise2(x * 2.1 + 13.7, z * 2.1 - 4.3, salt + 91) * 0.35;
}
