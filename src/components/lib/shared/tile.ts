/** The order the dots of an 8 by 8 tile come on in, each from 0 to 1. The same tile every ordered dither here uses. */
export const TILE = (() => {
  let m = [[0]];
  while (m.length < 8) {
    const n = m.length;
    m = Array.from({ length: n * 2 }, (_, y) => Array.from({ length: n * 2 }, (_, x) => m[y % n][x % n] * 4 + [[0, 2], [3, 1]][y < n ? 0 : 1][x < n ? 0 : 1]));
  }
  return m.map((row) => row.map((v) => (v + 0.5) / 64));
})();
