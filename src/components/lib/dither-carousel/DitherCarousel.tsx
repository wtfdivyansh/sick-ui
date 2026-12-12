"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import {
  animate,
  motion,
  useInView,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
  type MotionValue,
} from "framer-motion";
import { cn } from "../../../lib/utils";
import {
  originAtCenter,
  originFromButton,
  originFromPointer,
  paintDitherReveal,
  type DitherFalloff,
  type DitherMatrixSize,
  type Point,
} from "./ditherReveal";
import { Button } from "@ui-sdk/react/button";

export type { DitherFalloff, DitherMatrixSize } from "./ditherReveal";

export type DitherOrigin = "button" | "pointer" | "center";
export type DitherEasing = "linear" | "easeOut" | "easeInOut" | "expo";
/** A preset name, cubic-bezier control points, or a custom (t) => progress curve. */
export type DitherEasingValue =
  | DitherEasing
  | [number, number, number, number]
  | ((t: number) => number);
export type DitherAspect = "3/4" | "4/5" | "1/1" | "4/3";
export type DitherTheme = "light" | "dark" | "system";
export type DitherChrome = "buttons" | "gallery";
export type DitherCarouselImage = { src: string; alt: string };

export type DitherCarouselProps = {
  images: DitherCarouselImage[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  onTransitionEnd?: (index: number) => void;
  loop?: boolean;
  className?: string;
  /** "buttons" is the circular-chevron carousel; "gallery" swaps them for an
      Apple Photos–style thumbnail rail. */
  variant?: DitherChrome;

  /** Seconds for the full reveal. */
  duration?: number;
  /** Preset name, cubic-bezier control points (e.g. [0.16, 1, 0.3, 1]), or
      a custom (t: 0..1) => 0..1 function. */
  easing?: DitherEasingValue;
  /** Width of the dithered fade band, in CSS pixels. */
  feather?: number;
  falloff?: DitherFalloff;
  falloffPower?: number;
  /** 0..1 deterministic wobble of the reveal edge. */
  wobble?: number;
  /** 0..1 deterministic per-cell threshold jitter. */
  jitter?: number;
  /** Incoming-image scale at the beginning of the reveal. */
  settleScale?: number;
  origin?: DitherOrigin;
  /** Seconds used to finish the running reveal before a queued one starts. */
  fastForward?: number;

  /** Square dither cell edge, in CSS pixels. */
  cellSize?: number;
  matrixSize?: DitherMatrixSize;

  autoplay?: boolean;
  /** Autoplay interval in seconds. */
  interval?: number;
  showDots?: boolean;

  /** Overall card width, in CSS pixels. */
  width?: number;
  aspect?: DitherAspect;
  ringPadding?: number;
  outerRadius?: number;
  buttonSize?: number;
  buttonInset?: number;
  theme?: DitherTheme;
};

const EASE_CURVES: Record<
  DitherEasing,
  "linear" | [number, number, number, number]
> = {
  linear: "linear",
  easeOut: [0.16, 1, 0.3, 1],
  easeInOut: [0.65, 0, 0.35, 1],
  expo: [0.19, 1, 0.22, 1],
};

function resolveEasing(value: DitherEasingValue) {
  return typeof value === "string" ? EASE_CURVES[value] : value;
}

const ASPECT_RATIOS: Record<DitherAspect, string> = {
  "3/4": "3 / 4",
  "4/5": "4 / 5",
  "1/1": "1 / 1",
  "4/3": "4 / 3",
};

const TAP_SPRING = { type: "spring", stiffness: 520, damping: 32, mass: 0.6 } as const;

type Overlay = {
  id: number;
  from: number;
  to: number;
  origin: Point;
  image: HTMLImageElement;
  finishing: boolean;
  done: boolean;
};

type Fade = { id: number; to: number };
type ClientPoint = { x: number; y: number };
type Side = "left" | "right" | "center";

function clampIndex(value: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(count - 1, Math.max(0, Math.round(value)));
}

function stepIndex(
  current: number,
  direction: -1 | 1,
  count: number,
  loop: boolean
): number | null {
  if (count < 2) return null;
  const next = current + direction;
  if (loop) return ((next % count) + count) % count;
  if (next < 0 || next > count - 1) return null;
  return next;
}

/* Jumps have no click side of their own: use the shorter way round the loop so
   a dot or an external index change grows from the nearer button. */
function nearestSide(
  from: number,
  to: number,
  count: number,
  loop: boolean
): Side {
  if (to === from) return "center";
  if (!loop) return to > from ? "right" : "left";
  const forward = (to - from + count) % count;
  const backward = (from - to + count) % count;
  return forward <= backward ? "right" : "left";
}

function Chevron({ direction, size }: { direction: "previous" | "next"; size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="relative"
    >
      <path d={direction === "next" ? "m9 18 6-6-6-6" : "m15 18-6-6 6-6"} />
    </svg>
  );
}

type NavButtonProps = {
  side: "left" | "right";
  size: number;
  inset: number;
  disabled: boolean;
  onNavigate: (event: React.MouseEvent<HTMLButtonElement>) => void;
};

const NavButton = React.forwardRef<HTMLButtonElement, NavButtonProps>(
  function NavButton({ side, size, inset, disabled, onNavigate }, ref) {
    const isPrevious = side === "left";

    return (
      <Button
        ref={ref}
        aria-label={isPrevious ? "Previous image" : "Next image"}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
        onClick={disabled ? undefined : (event) => onNavigate?.(event as React.MouseEvent<HTMLButtonElement>)}
        className={cn(
          "absolute z-20 grid cursor-pointer place-items-center rounded-full text-[var(--dc-chevron)]",
          "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--dc-focus)]",
          "bg-[var(--dc-button)] [-webkit-tap-highlight-color:transparent]",
          disabled && "pointer-events-none cursor-default opacity-40"
        )}
        render={<motion.button variants={{ rest: {}, hover: {} }} initial="rest" animate="rest" whileHover={disabled ? undefined : "hover"} whileTap={disabled ? undefined : { scale: 0.94 }} transition={TAP_SPRING} style={{
          width: size,
          height: size,
          top: "50%",
          marginTop: -size / 2,
          ...(isPrevious ? { left: inset } : { right: inset }),
        }} />}
      >
        <motion.span
          aria-hidden="true"
          variants={{ rest: { opacity: 0 }, hover: { opacity: 1 } }}
          initial="rest"
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="pointer-events-none absolute inset-0 rounded-full bg-[var(--dc-button-hover)]"
        />
        <Chevron
          direction={isPrevious ? "previous" : "next"}
          size={Math.max(14, Math.round(size * 0.4))}
        />
      </Button>
    );
  }
);

type CardChromeProps = {
  width: number;
  aspect: DitherAspect;
  ringPadding: number;
  outerRadius: number;
  innerRadius: number;
  outlined: boolean;
  photoRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
};

function CardChrome({
  width,
  aspect,
  ringPadding,
  outerRadius,
  innerRadius,
  outlined,
  photoRef,
  children,
}: CardChromeProps) {
  return (
    <div
      className={cn(
        "relative bg-[var(--dc-ring)]",
        outlined && "border-0"
      )}
      style={{
        width,
        maxWidth: "100%",
        padding: ringPadding,
        borderRadius: outerRadius,
        boxSizing: "border-box",
      }}
    >
      <div
        ref={photoRef}
        className="relative overflow-hidden bg-[var(--dc-ring)]"
        style={{
          aspectRatio: ASPECT_RATIOS[aspect],
          borderRadius: innerRadius,
        }}
      >
        {children}
      </div>
    </div>
  );
}

type ThumbnailRailProps = {
  images: DitherCarouselImage[];
  activeIndex: number;
  inset: number;
  activeThumbRef: React.RefObject<HTMLButtonElement | null>;
  onPick: (index: number, element: HTMLButtonElement) => void;
};

/* Apple Photos–style filmstrip. The selected frame is a taller portrait; the
   rest are squares, all bottom-aligned on a soft scrim. */
function ThumbnailRail({
  images,
  activeIndex,
  inset,
  activeThumbRef,
  onPick,
}: ThumbnailRailProps) {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-1/3"
        style={{ background: "var(--dc-gallery-scrim)" }}
      />
      <div
        role="group"
        aria-label="Image thumbnails"
        className="absolute inset-x-0 z-30 flex items-end justify-center gap-[5px]"
        style={{ bottom: inset, paddingLeft: inset, paddingRight: inset }}
      >
        {images.map((image, i) => {
          const active = i === activeIndex;
          return (
            <Button
              key={`${image.src}-${i}`}
              ref={active ? activeThumbRef : undefined}
              aria-label={`Show image ${i + 1}`}
              aria-current={active ? "true" : undefined}
              onClick={(event) => onPick(i, event.currentTarget as HTMLButtonElement)}
              className={cn(
                "relative shrink-0 cursor-pointer overflow-hidden rounded-[8px] bg-cover bg-center",
                "transition-[width,height,opacity] duration-300 ease-out",
                "focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--dc-focus)]",
                active ? "opacity-100" : "opacity-45 hover:opacity-80"
              )}
              render={<motion.button whileTap={{ scale: 0.96 }} transition={TAP_SPRING} style={{
                width: active ? 48 : 42,
                height: active ? 64 : 42,
                backgroundImage: `url("${image.src}")`,
              }} />}
            />
          );
        })}
      </div>
    </>
  );
}

type TransitionCanvasProps = {
  image: HTMLImageElement;
  progress: MotionValue<number>;
  origin: Point;
  active: boolean;
  feather: number;
  falloff: DitherFalloff;
  falloffPower: number;
  wobble: number;
  jitter: number;
  settleScale: number;
  cellSize: number;
  matrixSize: DitherMatrixSize;
};

/* The only thing that ever paints the incoming image during a dither
   transition. It is mounted for the life of that transition and never reads
   pixels back, so cross-origin sources need no CORS headers. */
function TransitionCanvas({
  image,
  progress,
  origin,
  active,
  feather,
  falloff,
  falloffPower,
  wobble,
  jitter,
  settleScale,
  cellSize,
  matrixSize,
}: TransitionCanvasProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    let frame = 0;

    const paint = () => {
      frame = 0;
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;

      paintDitherReveal({
        canvas,
        image,
        width,
        height,
        dpr: Math.min(2, window.devicePixelRatio || 1),
        cellSize,
        matrixSize,
        progress: progress.get(),
        origin,
        feather,
        falloff,
        falloffPower,
        wobble,
        jitter,
        settle: settleScale,
      });
    };

    const schedule = () => {
      if (!active || frame) return;
      frame = requestAnimationFrame(paint);
    };

    const resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(host);
    const unsubscribe = progress.on("change", schedule);
    schedule();

    return () => {
      unsubscribe();
      resizeObserver.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [
    image,
    progress,
    origin,
    active,
    feather,
    falloff,
    falloffPower,
    wobble,
    jitter,
    settleScale,
    cellSize,
    matrixSize,
  ]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full select-none"
    />
  );
}

export default function DitherCarousel({
  images,
  index,
  defaultIndex = 0,
  onIndexChange,
  onTransitionEnd,
  loop = true,
  className,
  variant = "buttons",

  duration = 1.2,
  easing = "easeOut",
  feather = 110,
  falloff = "smoothstep",
  falloffPower = 1.4,
  wobble = 0.55,
  jitter = 0.35,
  settleScale = 1.04,
  origin = "button",
  fastForward = 0.12,

  cellSize = 4,
  matrixSize = 4,

  autoplay = false,
  interval = 4,
  showDots = false,

  width = 360,
  aspect = "3/4",
  ringPadding = 14,
  outerRadius = 30,
  buttonSize = 44,
  buttonInset = 14,
  theme = "system",
}: DitherCarouselProps) {
  const count = images.length;
  const startIndex = clampIndex(index ?? defaultIndex, count);

  const [baseIndex, setBaseIndex] = React.useState(startIndex);
  const [overlay, setOverlay] = React.useState<Overlay | null>(null);
  const [fade, setFade] = React.useState<Fade | null>(null);
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const photoRef = React.useRef<HTMLDivElement>(null);
  const previousButtonRef = React.useRef<HTMLButtonElement>(null);
  const nextButtonRef = React.useRef<HTMLButtonElement>(null);
  const activeThumbRef = React.useRef<HTMLButtonElement>(null);

  const progress = useMotionValue(0);
  const reduceMotion = useReducedMotion() ?? false;
  const inView = useInView(rootRef, { amount: 0.2 });

  const baseIndexRef = React.useRef(startIndex);
  const targetIndexRef = React.useRef(startIndex);
  const lastEmittedRef = React.useRef<number | null>(null);

  const overlayRef = React.useRef<Overlay | null>(null);
  const activeRef = React.useRef<Overlay | null>(null);
  const queuedRef = React.useRef<{ index: number; origin: Point } | null>(null);
  const fadeRef = React.useRef<Fade | null>(null);
  const animationRef = React.useRef<AnimationPlaybackControls | null>(null);
  const loadTokenRef = React.useRef(0);
  const idRef = React.useRef(0);
  const imageCacheRef = React.useRef(new Map<string, Promise<HTMLImageElement>>());

  const imagesRef = React.useRef(images);
  imagesRef.current = images;
  const variantRef = React.useRef(variant);
  variantRef.current = variant;
  const reduceMotionRef = React.useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;
  const loopRef = React.useRef(loop);
  loopRef.current = loop;
  const originModeRef = React.useRef(origin);
  originModeRef.current = origin;
  const durationRef = React.useRef(duration);
  durationRef.current = duration;
  const easingRef = React.useRef(easing);
  easingRef.current = easing;
  const fastForwardRef = React.useRef(fastForward);
  fastForwardRef.current = fastForward;
  const onIndexChangeRef = React.useRef(onIndexChange);
  onIndexChangeRef.current = onIndexChange;
  const onTransitionEndRef = React.useRef(onTransitionEnd);
  onTransitionEndRef.current = onTransitionEnd;

  const loadImage = React.useCallback((src: string) => {
    const cache = imageCacheRef.current;
    const cached = cache.get(src);
    if (cached) return cached;

    const promise = new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new window.Image();
      image.decoding = "async";
      image.onload = () => {
        const decoded =
          typeof image.decode === "function" ? image.decode() : Promise.resolve();
        decoded.then(() => resolve(image)).catch(reject);
      };
      image.onerror = () => reject(new Error(`Could not load ${src}`));
      /* No crossOrigin: drawing a tainted image is fine because the canvas is
         never read back. */
      image.src = src;
    });

    cache.set(src, promise);
    promise.catch(() => cache.delete(src));
    return promise;
  }, []);

  /* Preload and decode the current image and both neighbours. */
  React.useEffect(() => {
    const list = imagesRef.current;
    const total = list.length;
    if (!total) return;
    const ids = new Set([
      baseIndex,
      (baseIndex + 1) % total,
      (baseIndex - 1 + total) % total,
    ]);
    ids.forEach((i) => {
      const source = list[i]?.src;
      if (source) void loadImage(source).catch(() => undefined);
    });
  }, [baseIndex, images, loadImage]);

  const finishOverlayRef = React.useRef<(overlay: Overlay) => void>(() => undefined);
  const finishFadeRef = React.useRef<(fade: Fade) => void>(() => undefined);
  const startOverlayRef = React.useRef<
    (from: number, to: number, originPoint: Point) => Promise<void>
  >(async () => undefined);
  const fastForwardRefFn = React.useRef<(overlay: Overlay) => void>(() => undefined);
  const requestStepRef = React.useRef<
    (direction: -1 | 1, side: Side, clientPoint?: ClientPoint) => void
  >(() => undefined);
  const requestAbsoluteRef = React.useRef<
    (target: number, side: Side, clientPoint?: ClientPoint) => void
  >(() => undefined);
  const autoplayStepRef = React.useRef<() => void>(() => undefined);

  function photoRect() {
    return photoRef.current?.getBoundingClientRect() ?? null;
  }

  function resolveOrigin(side: Side, clientPoint?: ClientPoint): Point {
    const rect = photoRect();
    if (!rect) return { x: 0, y: 0 };

    if (originModeRef.current === "center") {
      return originAtCenter(rect.width, rect.height);
    }

    if (originModeRef.current === "pointer" && clientPoint) {
      return originFromPointer(rect, clientPoint.x, clientPoint.y);
    }

    const button =
      side === "left"
        ? previousButtonRef.current
        : side === "right"
          ? nextButtonRef.current
          : null;

    if (button) {
      return originFromButton(rect, button.getBoundingClientRect());
    }

    /* Gallery chrome has no side buttons; keyboard/autoplay reveals come from
       the currently selected thumbnail. */
    if (variantRef.current === "gallery" && activeThumbRef.current) {
      return originFromButton(
        rect,
        activeThumbRef.current.getBoundingClientRect()
      );
    }

    return originAtCenter(rect.width, rect.height);
  }

  function finishOverlay(current: Overlay) {
    if (overlayRef.current?.id !== current.id || current.done) return;

    animationRef.current?.stop();
    animationRef.current = null;
    progress.set(1);

    /* Base image and canvas state change in this one commit. The canvas still
       shows the new photo at p = 1, so the DOM handoff can never expose a blank
       frame. The cleanup effect below drops the canvas on the next frame. */
    baseIndexRef.current = current.to;
    setBaseIndex(current.to);
    onTransitionEndRef.current?.(current.to);

    const done: Overlay = { ...current, finishing: false, done: true };
    overlayRef.current = done;
    activeRef.current = null;
    setOverlay(done);

    const queued = queuedRef.current;
    queuedRef.current = null;
    if (queued && queued.index !== baseIndexRef.current) {
      void startOverlayRef.current(baseIndexRef.current, queued.index, queued.origin);
    }
  }
  finishOverlayRef.current = finishOverlay;

  function finishFade(current: Fade) {
    if (fadeRef.current?.id !== current.id) return;
    baseIndexRef.current = current.to;
    setBaseIndex(current.to);
    fadeRef.current = null;
    setFade(null);
    onTransitionEndRef.current?.(current.to);
  }
  finishFadeRef.current = finishFade;

  async function startOverlay(from: number, to: number, originPoint: Point) {
    const list = imagesRef.current;
    const data = list[to];
    if (!data) return;
    if (to === from && !activeRef.current) return;

    const token = ++loadTokenRef.current;
    let image: HTMLImageElement;
    try {
      image = await loadImage(data.src);
    } catch {
      return;
    }
    if (token !== loadTokenRef.current) return;

    /* A different transition grabbed the stage while this image decoded. */
    if (activeRef.current) {
      queuedRef.current = { index: to, origin: originPoint };
      fastForwardRefFn.current(activeRef.current);
      return;
    }

    const next: Overlay = {
      id: ++idRef.current,
      from,
      to,
      origin: originPoint,
      image,
      finishing: false,
      done: false,
    };

    progress.set(0);
    overlayRef.current = next;
    activeRef.current = next;
    setOverlay(next);

    lastEmittedRef.current = to;
    onIndexChangeRef.current?.(to);

    animationRef.current?.stop();
    animationRef.current = animate(progress, 1, {
      duration: Math.max(0.05, durationRef.current),
      ease: resolveEasing(easingRef.current),
      onComplete: () => finishOverlayRef.current(next),
    });
  }
  startOverlayRef.current = startOverlay;

  function fastForwardActive(current: Overlay) {
    if (current.finishing || current.done) return;
    current.finishing = true;
    animationRef.current?.stop();
    animationRef.current = animate(progress, 1, {
      duration: Math.max(0.02, fastForwardRef.current),
      ease: "easeOut",
      onComplete: () => finishOverlayRef.current(current),
    });
  }
  fastForwardRefFn.current = fastForwardActive;

  async function startFade(to: number) {
    const data = imagesRef.current[to];
    if (!data) return;

    const token = ++loadTokenRef.current;
    try {
      await loadImage(data.src);
    } catch {
      return;
    }
    if (token !== loadTokenRef.current) return;

    const running = fadeRef.current;
    if (running) {
      baseIndexRef.current = running.to;
      setBaseIndex(running.to);
      onTransitionEndRef.current?.(running.to);
      fadeRef.current = null;
      setFade(null);
    }

    if (to === baseIndexRef.current) {
      targetIndexRef.current = to;
      return;
    }

    const next: Fade = { id: ++idRef.current, to };
    fadeRef.current = next;
    setFade(next);
    lastEmittedRef.current = to;
    onIndexChangeRef.current?.(to);
  }

  function requestStep(
    direction: -1 | 1,
    side: Side,
    clientPoint?: ClientPoint
  ) {
    const list = imagesRef.current;
    if (list.length < 2) return;

    const next = stepIndex(
      targetIndexRef.current,
      direction,
      list.length,
      loopRef.current
    );
    if (next === null) return;

    targetIndexRef.current = next;
    const originPoint = resolveOrigin(side, clientPoint);
    void loadImage(list[next].src).catch(() => undefined);

    if (reduceMotionRef.current) {
      void startFade(next);
      return;
    }

    if (activeRef.current) {
      queuedRef.current = { index: next, origin: originPoint };
      fastForwardActive(activeRef.current);
      return;
    }

    void startOverlay(baseIndexRef.current, next, originPoint);
  }
  requestStepRef.current = requestStep;

  function beginAbsolute(target: number, originPoint: Point) {
    const list = imagesRef.current;
    if (!list.length) return;

    const to = clampIndex(target, list.length);
    const logical =
      queuedRef.current?.index ??
      activeRef.current?.to ??
      targetIndexRef.current;

    if (to === logical) return;

    targetIndexRef.current = to;
    void loadImage(list[to].src).catch(() => undefined);

    if (reduceMotionRef.current) {
      void startFade(to);
      return;
    }

    if (activeRef.current) {
      queuedRef.current = { index: to, origin: originPoint };
      fastForwardActive(activeRef.current);
      return;
    }

    void startOverlay(baseIndexRef.current, to, originPoint);
  }

  function requestAbsolute(
    target: number,
    side: Side,
    clientPoint?: ClientPoint
  ) {
    beginAbsolute(target, resolveOrigin(side, clientPoint));
  }
  requestAbsoluteRef.current = requestAbsolute;

  autoplayStepRef.current = () => requestStep(1, "right");

  /* The controlled entry point. Echoes of our own onIndexChange are ignored;
     only genuinely external index changes animate. */
  const externalRequestRef = React.useRef<(target: number) => void>(() => undefined);
  externalRequestRef.current = (target) => {
    const logical =
      queuedRef.current?.index ??
      activeRef.current?.to ??
      targetIndexRef.current;
    requestAbsolute(
      target,
      nearestSide(logical, target, imagesRef.current.length, loopRef.current)
    );
  };

  React.useEffect(() => {
    if (index === undefined) return;
    const total = imagesRef.current.length;
    if (!total) return;

    const target = clampIndex(index, total);
    if (target === lastEmittedRef.current) return;
    if (target === baseIndexRef.current && !activeRef.current && !fadeRef.current) {
      return;
    }
    if (target === targetIndexRef.current && (activeRef.current || fadeRef.current)) {
      return;
    }
    externalRequestRef.current(target);
  }, [index, images.length]);

  /* At most one transition is queued; the newest target wins and every click
     still advances the logical index. */
  React.useEffect(() => {
    if (!autoplay || !inView || hovered || focused || count < 2) return;
    const timer = window.setInterval(
      () => autoplayStepRef.current(),
      Math.max(0.5, interval) * 1000
    );
    return () => window.clearInterval(timer);
  }, [autoplay, interval, inView, hovered, focused, count]);

  /* Drop the finished canvas one frame after the base image committed. */
  React.useEffect(() => {
    if (!overlay?.done) return;
    const id = overlay.id;
    const frame = requestAnimationFrame(() => {
      if (overlayRef.current?.id === id) {
        overlayRef.current = null;
        setOverlay(null);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [overlay]);

  React.useEffect(() => {
    return () => {
      animationRef.current?.stop();
      loadTokenRef.current += 1;
    };
  }, []);

  const shownIndex = overlay?.to ?? fade?.to ?? baseIndex;
  const activeImage = images[baseIndex] ?? images[0];

  const previousDisabled = count < 2 || (!loop && shownIndex <= 0);
  const nextDisabled = count < 2 || (!loop && shownIndex >= count - 1);

  const navigate = (direction: -1 | 1, side: Side) =>
    (event: React.MouseEvent<HTMLButtonElement>) => {
      cue("navigate", { emphasis: "subtle", direction: direction > 0 ? "forward" : "back" });
      const keyboardActivated = event.detail === 0;
      const point =
        originModeRef.current === "pointer" && !keyboardActivated
          ? { x: event.clientX, y: event.clientY }
          : undefined;
      requestStepRef.current(direction, side, point);
    };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      requestStepRef.current(-1, "left");
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      requestStepRef.current(1, "right");
    }
  };

  const jumpTo = (target: number) => {
    const current =
      queuedRef.current?.index ?? activeRef.current?.to ?? targetIndexRef.current;
    if (target === current) return;
    cue("navigate", { emphasis: "subtle", direction: target > current ? "forward" : "back" });
    requestAbsoluteRef.current(
      target,
      nearestSide(current, target, count, loop)
    );
  };

  /* Gallery rail: the selected thumbnail's own centre is the reveal origin. */
  const pickThumbnail = (target: number, element: HTMLButtonElement) => {
    const current =
      queuedRef.current?.index ?? activeRef.current?.to ?? targetIndexRef.current;
    if (target === current) return;
    cue("select", { direction: target > current ? "forward" : "back" });
    const rect = photoRect();
    if (!rect) return;
    beginAbsolute(target, originFromButton(rect, element.getBoundingClientRect()));
  };

  const innerRadius = Math.max(0, outerRadius - ringPadding * 0.55);

  if (count === 0) return null;

  return (
    <div
      ref={rootRef}
      role="group"
      aria-roledescription="carousel"
      aria-label="Image carousel"
      data-theme={theme === "system" ? undefined : theme}
      className={cn("relative flex flex-col items-center", className)}
      onKeyDown={handleKeyDown}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
    >
      <CardChrome
        width={width}
        aspect={aspect}
        ringPadding={ringPadding}
        outerRadius={outerRadius}
        innerRadius={innerRadius}
        outlined={variant === "gallery"}
        photoRef={photoRef}
      >
        {/* The resting layer must be a real, crisp <img>; next/image's
            generated markup is not wanted under the canvas handoff. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={activeImage.src}
          alt={activeImage.alt}
          draggable={false}
          className="absolute inset-0 h-full w-full select-none object-cover"
        />

        {!reduceMotion && overlay ? (
          <TransitionCanvas
            key={overlay.id}
            image={overlay.image}
            progress={progress}
            origin={overlay.origin}
            active={inView}
            feather={feather}
            falloff={falloff}
            falloffPower={falloffPower}
            wobble={wobble}
            jitter={jitter}
            settleScale={settleScale}
            cellSize={cellSize}
            matrixSize={matrixSize}
          />
        ) : null}

        {reduceMotion && fade ? (
          <motion.img
            key={fade.id}
            src={images[fade.to]?.src}
            alt=""
            aria-hidden="true"
            draggable={false}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.15, ease: "linear" }}
            onAnimationComplete={() => finishFadeRef.current(fade)}
            className="pointer-events-none absolute inset-0 z-10 h-full w-full select-none object-cover"
          />
        ) : null}

        {variant === "gallery" ? (
          <ThumbnailRail
            images={images}
            activeIndex={shownIndex}
            inset={buttonInset}
            activeThumbRef={activeThumbRef}
            onPick={pickThumbnail}
          />
        ) : (
          <>
            <NavButton
              ref={previousButtonRef}
              side="left"
              size={buttonSize}
              inset={buttonInset}
              disabled={previousDisabled}
              onNavigate={navigate(-1, "left")}
            />
            <NavButton
              ref={nextButtonRef}
              side="right"
              size={buttonSize}
              inset={buttonInset}
              disabled={nextDisabled}
              onNavigate={navigate(1, "right")}
            />
          </>
        )}
      </CardChrome>

      {showDots && variant === "buttons" && count > 1 ? (
        <div
          role="group"
          aria-label="Choose image"
          className="mt-4 flex items-center gap-1.5"
        >
          {images.map((image, i) => {
            const active = i === shownIndex;
            return (
              <Button
                key={`${image.src}-${i}`}
                aria-label={`Go to image ${i + 1}`}
                aria-current={active ? "true" : undefined}
                onClick={() => jumpTo(i)}
                className="grid size-4 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--dc-focus)] [-webkit-tap-highlight-color:transparent]"
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full transition-colors duration-200",
                    active
                      ? "bg-[var(--dc-dot-active)]"
                      : "bg-[var(--dc-dot)]"
                  )}
                />
              </Button>
            );
          })}
        </div>
      ) : null}

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {`Image ${shownIndex + 1} of ${count}`}
      </p>
    </div>
  );
}
