"use client";

import * as React from "react";
import type { MotionValue } from "framer-motion";

/**
 * Measures an element's intrinsic height and writes it into a motion value.
 *
 * - `useLayoutEffect` gives a synchronous first read (no flash at 0).
 * - `ResizeObserver` keeps it current as rows and the composer come and go.
 * - Re-reads once webfonts land, since text metrics move with them.
 *
 * Nothing here touches React state: the height change is a motion-value update,
 * so a resize never re-renders the list.
 */
export function useMeasuredHeight(
  ref: React.RefObject<HTMLElement | null>,
  target: MotionValue<number>,
  onFirstMeasure?: (height: number) => void,
  deps: React.DependencyList = [],
) {
  const firstRef = React.useRef(true);
  const callbackRef = React.useRef(onFirstMeasure);
  callbackRef.current = onFirstMeasure;

  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;

    let disposed = false;

    const read = () => {
      if (disposed) return;
      const height = element.getBoundingClientRect().height;
      if (!height) return;
      if (firstRef.current) {
        firstRef.current = false;
        target.jump(height);
        callbackRef.current?.(height);
      } else {
        target.set(height);
      }
    };

    read();

    let fontsReady = false;
    if (typeof document !== "undefined" && "fonts" in document) {
      document.fonts.ready
        .then(() => {
          if (fontsReady) return;
          fontsReady = true;
          read();
        })
        .catch(() => {});
    }

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => read())
        : null;
    observer?.observe(element);

    return () => {
      disposed = true;
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, target, ...deps]);
}
