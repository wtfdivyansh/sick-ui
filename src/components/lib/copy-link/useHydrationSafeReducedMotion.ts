"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";

/**
 * `useReducedMotion` observes a media query the server cannot see, so branching
 * rendered markup on it desyncs hydration. This returns false until after the
 * first commit, keeping the hydrated tree identical to SSR.
 */
export function useHydrationSafeReducedMotion(): boolean {
  const prefersReduce = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  return mounted && prefersReduce === true;
}
