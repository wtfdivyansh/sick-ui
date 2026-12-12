"use client";

import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

/**
 * Whether to cut motion short, from the system's reduced-motion setting. Unlike
 * Motion's useReducedMotion, it answers false until the page has hydrated: the server
 * can't know the setting, so the first client render has to match what it rendered,
 * or React reports a hydration mismatch. Anything rendered differently under reduced
 * motion (an initial state, a press effect) switches over just after.
 */
export function useReduceMotion() {
  const reduce = useReducedMotion();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  return hydrated && !!reduce;
}
