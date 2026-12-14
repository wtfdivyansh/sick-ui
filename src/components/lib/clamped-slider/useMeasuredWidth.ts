"use client";

import * as React from "react";
import { useMotionValue, type MotionValue } from "motion/react";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

export type MeasuredWidthOptions = {
  overhead: number;
  maxLabelInset: number;
};

export type MeasuredWidths = {
  laneW: MotionValue<number>;
  minW: MotionValue<number>;
  maxLabelW: MotionValue<number>;
  maxLabelLeft: MotionValue<number>;
};

export function useMeasuredWidth(
  laneRef: React.RefObject<HTMLElement | null>,
  sizerRef: React.RefObject<HTMLElement | null>,
  maxLabelRef: React.RefObject<HTMLElement | null>,
  { overhead, maxLabelInset }: MeasuredWidthOptions
): MeasuredWidths {
  const laneW = useMotionValue(0);
  const minW = useMotionValue(0);
  const maxLabelW = useMotionValue(0);
  const maxLabelLeft = useMotionValue(0);
  const [, setMeasured] = React.useState(false);

  useIsomorphicLayoutEffect(() => {
    let active = true;

    const measure = () => {
      if (!active) return;
      const lane = laneRef.current;
      const sizer = sizerRef.current;
      if (!lane || !sizer) return;

      const laneWidth = lane.getBoundingClientRect().width;
      const contentWidth = sizer.getBoundingClientRect().width;
      const labelWidth = maxLabelRef.current
        ? maxLabelRef.current.getBoundingClientRect().width
        : 0;

      laneW.set(laneWidth);
      minW.set(overhead + contentWidth);
      maxLabelW.set(labelWidth);
      maxLabelLeft.set(laneWidth - maxLabelInset - labelWidth);
    };

    measure();
    // Values worked out from these aren't listening yet, so draw once more, before anything is
    // painted, and they read the first size then.
    setMeasured(true);

    const observer = new ResizeObserver(measure);
    if (laneRef.current) observer.observe(laneRef.current);
    if (sizerRef.current) observer.observe(sizerRef.current);
    if (maxLabelRef.current) observer.observe(maxLabelRef.current);

    let disposed = false;
    document.fonts?.ready.then(() => {
      if (!disposed) measure();
    });

    return () => {
      active = false;
      disposed = true;
      observer.disconnect();
    };
  }, [
    laneRef,
    sizerRef,
    maxLabelRef,
    overhead,
    maxLabelInset,
    laneW,
    minW,
    maxLabelW,
    maxLabelLeft,
  ]);

  return { laneW, minW, maxLabelW, maxLabelLeft };
}
