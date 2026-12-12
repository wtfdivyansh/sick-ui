export type DiffChar = {
  id: string;
  ch: string;
  fresh: boolean;
  delay: number;
};

export function initialChars(value: string): DiffChar[] {
  return Array.from(value).map((ch, i) => ({
    id: `i${i}`,
    ch,
    fresh: false,
    delay: 0,
  }));
}

/**
 * Longest-common-subsequence alignment between the old characters and the new
 * string. Matched characters inherit the old id; new characters get fresh ids
 * and a stagger index.
 */
export function diffChars(
  oldChars: DiffChar[],
  nextValue: string,
  nextId: () => string,
  stagger: number,
): DiffChar[] {
  const a = oldChars.map((c) => c.ch);
  const b = Array.from(nextValue);
  const m = a.length;
  const n = b.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  );

  for (let i = 1; i <= m; i += 1) {
    for (let j = 1; j <= n; j += 1) {
      dp[i][j] =
        a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1] + 1
          : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }

  const matches = new Array<number>(n).fill(-1);
  let i = m;
  let j = n;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      matches[j - 1] = i - 1;
      i -= 1;
      j -= 1;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1;
    } else {
      j -= 1;
    }
  }

  let freshIndex = 0;
  return b.map((ch, index) => {
    const oldIndex = matches[index];
    if (oldIndex >= 0) {
      return { id: oldChars[oldIndex].id, ch, fresh: false, delay: 0 };
    }
    const delay = freshIndex * stagger;
    freshIndex += 1;
    return { id: nextId(), ch, fresh: true, delay };
  });
}
