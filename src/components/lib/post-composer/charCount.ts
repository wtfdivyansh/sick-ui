export type CountMode = "graphemes" | "utf16";

let cachedSegmenter: Intl.Segmenter | null | undefined;

function getSegmenter(): Intl.Segmenter | null {
  if (cachedSegmenter !== undefined) return cachedSegmenter;
  try {
    cachedSegmenter =
      typeof Intl !== "undefined" && "Segmenter" in Intl
        ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
        : null;
  } catch {
    cachedSegmenter = null;
  }
  return cachedSegmenter;
}

/** Splits text into user-perceived characters, with an Array.from fallback. */
export function graphemes(text: string): string[] {
  const segmenter = getSegmenter();
  if (!segmenter) return Array.from(text);
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

export function countChars(text: string, mode: CountMode = "graphemes"): number {
  if (mode === "utf16") return text.length;
  return graphemes(text).length;
}

/**
 * Returns the string index where the first `limit` characters end, so
 * `text.slice(0, splitAt(text, limit))` keeps the prefix that fits.
 */
export function splitAt(
  text: string,
  limit: number,
  mode: CountMode = "graphemes",
): number {
  if (limit <= 0) return 0;
  if (mode === "utf16") return Math.min(text.length, limit);

  const segmenter = getSegmenter();
  if (!segmenter) {
    return Array.from(text).slice(0, limit).join("").length;
  }

  let taken = 0;
  for (const part of segmenter.segment(text)) {
    if (taken === limit) return part.index;
    taken += 1;
  }
  return text.length;
}

export function remaining(count: number, max: number): number {
  return max - count;
}
