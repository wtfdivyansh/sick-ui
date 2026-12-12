"use client";

import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type AnimationPlaybackControls,
  type MotionValue,
} from "motion/react";
import type { SelectionTone } from "./config";
import { CursorGlyph } from "./icons";

export type LinkTextMetrics = {
  textLeft: number;
  textRight: number;
  textCenterY: number;
  textWidth: number;
  visibleWidth: number;
  anchorRect: DOMRect;
  parentRect: DOMRect;
  charRects: { left: number; right: number }[];
};

function collectCharRects(anchor: HTMLElement) {
  const walker = document.createTreeWalker(anchor, NodeFilter.SHOW_TEXT);
  const rects: { left: number; right: number }[] = [];
  let node = walker.nextNode();
  while (node) {
    const text = node.textContent ?? "";
    for (let i = 0; i < text.length; i += 1) {
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const rect = range.getBoundingClientRect();
      rects.push({ left: rect.left, right: rect.right });
    }
    node = walker.nextNode();
  }
  return rects;
}

/**
 * Viewport-space metrics for the link text. Character rects are collected one
 * range per character; callers clamp to the visible portion of the link.
 */
export function measureLinkText(anchor: HTMLElement): LinkTextMetrics | null {
  const parent = anchor.parentElement;
  if (!parent) return null;
  const anchorRect = anchor.getBoundingClientRect();
  const parentRect = parent.getBoundingClientRect();
  const charRects = collectCharRects(anchor);
  if (charRects.length === 0) return null;

  const textLeft = charRects[0].left;
  const textWidth = charRects[charRects.length - 1].right - textLeft;
  const visibleWidth = Math.max(
    0,
    Math.min(textWidth, anchorRect.right - textLeft),
  );

  return {
    textLeft,
    textRight: textLeft + visibleWidth,
    textCenterY: anchorRect.top + anchorRect.height / 2,
    textWidth,
    visibleWidth,
    anchorRect,
    parentRect,
    charRects,
  };
}

/** ms one character takes to lift, glow and settle */
const WAVE_MS = 560;
/** ms between one character's wave and the next */
const WAVE_STAGGER = 16;

type CharWave = { el: HTMLElement; base: string; right: number };

/** A tight core and a wide bloom, in the flare's own colour. */
function halo(glow: string, a: number) {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return `0 0 0.18em color-mix(in srgb, ${glow} ${pct(a)}, transparent), 0 0 0.7em color-mix(in srgb, ${glow} ${pct(a * 0.7)}, transparent)`;
}

/**
 * One character's pass: it squashes narrow and tall as the highlight lifts it,
 * flares in the link's ink with a glow round it, overshoots on the way down and
 * lands back in the colour it started in. The lift is a share of an em, so the
 * wave is the same shape at every size the text renders at.
 */
function waveFrames(from: string, glow: string): Keyframe[] {
  return [
    {
      offset: 0,
      color: from,
      transform: "translateY(0) scale(1, 1)",
      textShadow: halo(glow, 0),
      easing: "cubic-bezier(0.3, 0, 0.2, 1)",
    },
    {
      offset: 0.2,
      color: glow,
      transform: "translateY(-0.06em) scale(0.92, 1.08)",
      textShadow: halo(glow, 0.9),
      easing: "cubic-bezier(0.4, 0, 0.2, 1)",
    },
    {
      offset: 0.5,
      color: glow,
      transform: "translateY(0.015em) scale(1.02, 0.985)",
      textShadow: halo(glow, 0.5),
      easing: "cubic-bezier(0.2, 0, 0, 1)",
    },
    {
      offset: 1,
      color: from,
      transform: "translateY(0) scale(1, 1)",
      textShadow: halo(glow, 0),
    },
  ];
}

export type LinkSelectionHandle = {
  measure: () => void;
  anchor: () => void;
  dragTo: (clientX: number) => void;
  settle: () => void;
  selectAll: () => void;
  deselect: (options: {
    durationMs: number;
    fade: boolean;
    snap: boolean;
    cursor: boolean;
  }) => void;
  clear: (fadeMs?: number) => void;
};

type LinkSelectionProps = {
  anchorRef: React.RefObject<HTMLAnchorElement | null>;
  selRight: MotionValue<number>;
  selOpacity: MotionValue<number>;
  tone: SelectionTone;
  radius: number;
  padX: number;
  padY: number;
  snapToChars: boolean;
  cursorSize: number;
  remeasureKey: string;
  /** wave each character as the highlight passes over it */
  wave: boolean;
};

export const LinkSelection = React.forwardRef<
  LinkSelectionHandle,
  LinkSelectionProps
>(function LinkSelection(
  {
    anchorRef,
    selRight,
    selOpacity,
    tone,
    radius,
    padX,
    padY,
    snapToChars,
    cursorSize,
    remeasureKey,
    wave,
  },
  ref,
) {
  const reduce = useReducedMotion();
  const [metrics, setMetrics] = React.useState<{
    selLeft: number;
    selTop: number;
    selHeight: number;
    fullWidth: number;
    textCenterY: number;
  } | null>(null);
  const [deselCursor, setDeselCursor] = React.useState(false);
  const metricsRef = React.useRef<LinkTextMetrics | null>(null);
  const selMax = useMotionValue(0);
  const controlsRef = React.useRef<AnimationPlaybackControls[]>([]);
  const timerRef = React.useRef<number | null>(null);

  const clipPath = useTransform([selRight, selMax], ([right, max]) => {
    const clipped = Math.max(0, (max as number) - (right as number));
    return `inset(0 ${clipped}px 0 0)`;
  });

  const cursorOpacity = useTransform(selOpacity, (v) => v * 0.55);

  const waveCharsRef = React.useRef<CharWave[]>([]);
  const litRef = React.useRef<Set<number>>(new Set());
  const glowRef = React.useRef("currentColor");

  /** Drop every character back to where the last wave found it. */
  const cancelWaves = React.useCallback(() => {
    for (const char of waveCharsRef.current) {
      for (const animation of char.el.getAnimations()) animation.cancel();
    }
    litRef.current.clear();
  }, []);

  /** Snapshot the link's characters and the ink its flare peaks in. */
  const readChars = React.useCallback(() => {
    const anchor = anchorRef.current;
    const m = metricsRef.current;
    if (!anchor || !m) {
      waveCharsRef.current = [];
      return;
    }
    glowRef.current = getComputedStyle(anchor).color;
    waveCharsRef.current = Array.from(
      anchor.querySelectorAll<HTMLElement>("[data-cl-char]"),
    ).map((el) => ({
      el,
      base: getComputedStyle(el).color,
      right: el.getBoundingClientRect().right - m.textLeft,
    }));
    litRef.current.clear();
  }, [anchorRef]);

  const light = React.useCallback((char: CharWave, delay: number) => {
    char.el.animate(waveFrames(char.base, glowRef.current), {
      duration: WAVE_MS,
      delay,
      easing: "linear",
    });
  }, []);

  /** Wave the characters the highlight's leading edge has just covered. */
  const waveTo = React.useCallback(
    (edge: number) => {
      if (!wave || reduce) return;
      waveCharsRef.current.forEach((char, i) => {
        if (litRef.current.has(i) || char.right + padX > edge + 0.5) return;
        litRef.current.add(i);
        light(char, 0);
      });
    },
    [wave, reduce, padX, light],
  );

  /** Wave whatever is still unlit, one character after another. */
  const waveRest = React.useCallback(() => {
    if (!wave || reduce) return;
    let step = 0;
    waveCharsRef.current.forEach((char, i) => {
      if (litRef.current.has(i)) return;
      litRef.current.add(i);
      light(char, step * WAVE_STAGGER);
      step += 1;
    });
  }, [wave, reduce, light]);

  const stopAnimations = React.useCallback(() => {
    controlsRef.current.forEach((control) => control.stop());
    controlsRef.current = [];
    cancelWaves();
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [cancelWaves]);

  const measure = React.useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const m = measureLinkText(anchor);
    if (!m) return;
    metricsRef.current = m;
    const visible = m.visibleWidth;
    const fullWidth = visible + padX * 2;
    const selLeft = m.textLeft - m.parentRect.left - padX;
    const selTop =
      m.anchorRect.top - m.parentRect.top - padY;
    const selHeight = m.anchorRect.height + padY * 2;
    const textCenterY = m.textCenterY - m.parentRect.top;

    setMetrics({ selLeft, selTop, selHeight, fullWidth, textCenterY });
    selMax.set(fullWidth);
    if (selRight.get() > fullWidth) selRight.set(fullWidth);
  }, [anchorRef, padX, padY, selMax, selRight]);

  React.useLayoutEffect(() => {
    measure();
    const anchor = anchorRef.current;
    const parent = anchor?.parentElement;
    let observer: ResizeObserver | undefined;
    if (parent) {
      observer = new ResizeObserver(measure);
      observer.observe(parent);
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
  }, [measure, remeasureKey, anchorRef]);

  React.useEffect(() => stopAnimations, [stopAnimations]);

  React.useImperativeHandle(
    ref,
    () => ({
      measure,
      anchor() {
        stopAnimations();
        readChars();
        selRight.set(0);
        selOpacity.set(1);
      },
      dragTo(clientX) {
        const m = metricsRef.current;
        if (!m) return;
        const local = clientX - m.parentRect.left;
        const textLocal = m.textLeft - m.parentRect.left;
        const full = m.visibleWidth + padX * 2;
        let edge: number;
        if (snapToChars) {
          const cursorText = local - textLocal;
          let snapped = 0;
          for (const rect of m.charRects) {
            const right = rect.right - m.textLeft;
            if (right > m.visibleWidth + 0.5) continue;
            const mid = (rect.left + rect.right) / 2 - m.textLeft;
            if (mid < cursorText) snapped = right + padX;
          }
          edge = snapped;
        } else {
          edge = local - textLocal + padX;
        }
        selRight.set(Math.min(full, Math.max(0, edge)));
        waveTo(edge);
      },
      settle() {
        const m = metricsRef.current;
        if (!m) return;
        selRight.set(m.visibleWidth + padX * 2);
        waveRest();
      },
      selectAll() {
        stopAnimations();
        const m = metricsRef.current;
        if (!m) return;
        readChars();
        selRight.set(m.visibleWidth + padX * 2);
        selOpacity.set(1);
        waveRest();
      },
      deselect({ durationMs, fade, snap, cursor }) {
        stopAnimations();
        const m = metricsRef.current;
        if (!m) return;
        const full = m.visibleWidth + padX * 2;
        const seconds = Math.max(0.08, durationMs / 1000);

        if (reduce) {
          selRight.set(0);
          controlsRef.current.push(
            animate(selOpacity, 0, {
              duration: Math.min(seconds, 0.18),
              ease: "easeOut",
            }),
          );
          return;
        }

        if (cursor) {
          setDeselCursor(true);
          timerRef.current = window.setTimeout(() => {
            setDeselCursor(false);
            timerRef.current = null;
          }, durationMs + 60);
        }

        if (snap) {
          const edges = m.charRects
            .map((rect) => rect.right - m.textLeft + padX)
            .filter((x) => x <= m.visibleWidth + padX + 0.5);
          const stops = Array.from(new Set([0, ...edges, full])).sort(
            (a, b) => a - b,
          );
          const progress = { value: 0 };
          controlsRef.current.push(
            animate(0, 1, {
              duration: seconds,
              ease: "easeInOut",
              onUpdate: (p) => {
                const remaining = full * (1 - p);
                let snapped = 0;
                for (const stop of stops) {
                  if (stop <= remaining + 0.5) snapped = stop;
                }
                selRight.set(snapped);
              },
            }),
          );
        } else {
          controlsRef.current.push(
            animate(selRight, 0, {
              duration: seconds,
              ease: "easeInOut",
            }),
          );
        }

        if (fade) {
          controlsRef.current.push(
            animate(selOpacity, 0, {
              duration: seconds,
              ease: "easeInOut",
            }),
          );
        }
      },
      clear(fadeMs = 0) {
        stopAnimations();
        setDeselCursor(false);
        if (fadeMs <= 0) {
          selRight.set(0);
          selOpacity.set(0);
          return;
        }
        const seconds = fadeMs / 1000;
        controlsRef.current.push(
          animate(selRight, 0, { duration: seconds, ease: "easeOut" }),
          animate(selOpacity, 0, { duration: seconds, ease: "easeOut" }),
        );
      },
    }),
    [
      measure,
      padX,
      reduce,
      readChars,
      selMax,
      selOpacity,
      selRight,
      snapToChars,
      stopAnimations,
      waveRest,
      waveTo,
    ],
  );

  const background =
    tone === "neutral"
      ? "var(--cl-selection-neutral)"
      : "var(--cl-selection-accent)";

  return (
    <>
      {metrics ? (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute"
          style={{
            left: metrics.selLeft,
            top: metrics.selTop,
            width: selMax,
            height: metrics.selHeight,
            borderRadius: radius,
            background,
            clipPath,
            opacity: selOpacity,
          }}
        />
      ) : null}
      {deselCursor && metrics ? (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute z-20 text-[var(--cl-cursor)]"
          style={{
            left: metrics.selLeft,
            top: metrics.textCenterY - cursorSize / 2,
            x: selRight,
            opacity: cursorOpacity,
          }}
        >
          <CursorGlyph size={cursorSize} />
        </motion.div>
      ) : null}
    </>
  );
});
