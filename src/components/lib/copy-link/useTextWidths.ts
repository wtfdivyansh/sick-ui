"use client";

import * as React from "react";

/**
 * Measures the rendered width of each string in the given font. Sizers live in
 * a host span that the caller renders; widths are read in a layout effect
 * (before paint) and re-read on resize and when fonts finish loading.
 */
export function useTextWidths(
  strings: readonly string[],
  fontClass: string,
): {
  widths: Record<string, number>;
  ready: boolean;
  hostRef: React.RefObject<HTMLSpanElement | null>;
} {
  const [widths, setWidths] = React.useState<Record<string, number>>({});
  const hostRef = React.useRef<HTMLSpanElement>(null);
  const key = strings.join("\u0001");
  const fontKey = fontClass;

  const measure = React.useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const next: Record<string, number> = {};
    for (const node of Array.from(host.children)) {
      const el = node as HTMLElement;
      const label = el.dataset.widthKey ?? el.textContent ?? "";
      next[label] = el.getBoundingClientRect().width;
    }
    setWidths((prev) => {
      const nextKeys = Object.keys(next);
      const prevKeys = Object.keys(prev);
      if (
        nextKeys.length === prevKeys.length &&
        nextKeys.every(
          (k) =>
            typeof prev[k] === "number" &&
            Math.abs(prev[k] - next[k]) < 0.05,
        )
      ) {
        return prev;
      }
      return next;
    });
  }, []);

  React.useLayoutEffect(() => {
    measure();

    const host = hostRef.current;
    let observer: ResizeObserver | undefined;
    if (host) {
      observer = new ResizeObserver(measure);
      observer.observe(host);
    }

    let alive = true;
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready
        .then(() => {
          if (alive) measure();
        })
        .catch(() => {});
    }

    return () => {
      alive = false;
      observer?.disconnect();
    };
  }, [measure, key, fontKey]);

  const ready = strings.every(
    (s) => typeof widths[s] === "number" && widths[s] >= 0,
  );

  return { widths, ready, hostRef };
}
