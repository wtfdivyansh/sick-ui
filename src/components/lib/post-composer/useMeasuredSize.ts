"use client";

import * as React from "react";
import type { MotionValue } from "motion/react";

type MeasureOptions = {
  axis?: "width" | "height";
  /** Custom read from the element; wins over `axis`. */
  map?: (element: HTMLElement) => number;
  onChange?: (size: number) => void;
};

/**
 * Reads an element synchronously in a layout effect, then keeps the reading
 * live with a ResizeObserver and a re-read once fonts settle. Values can land
 * in a motion value, a callback, or both.
 */
export function useMeasuredSize(
  ref: React.RefObject<HTMLElement | null>,
  target?: MotionValue<number> | null,
  options: MeasureOptions = {},
) {
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    const read = () => {
      const { axis = "height", map, onChange } = optionsRef.current;
      const size = map
        ? map(element)
        : axis === "width"
          ? element.getBoundingClientRect().width
          : element.getBoundingClientRect().height;
      target?.set(size);
      onChange?.(size);
    };

    read();
    const observer = new ResizeObserver(read);
    observer.observe(element);

    let alive = true;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          if (alive) read();
        })
        .catch(() => {});
    }

    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [ref, target]);
}
