"use client";

import { play as cue } from "@anaarsonist/ruido";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "../../../lib/utils";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { warmSound } from "../shared/warm-sound";
import { ROOM, paint, type Metal, type Tones } from "./cap";
import { CAP, LAMP, PLATE } from "./materials";

// A mute button that is a real key, in dots. The cap stands up out of a hole in a plate. Press it and it goes down
// until the rim's shade falls over it, and stays in with its lamp lit while you're muted.

/* ─── Config ────────────────────────────────────────────────────────────── */

/** Every number the button uses. Pass a partial to `tuning`. */
export type DitherMuteButtonTuning = {
  /** How far the cap stands out, in pixels. */
  tall: number;
  /** How far up a key that stays in stays, 0 to 1. */
  latch: number;
  /** How quickly it goes down, and how quickly it comes back. */
  down: number;
  back: number;
  /** How springy it is coming back, 0 to 1. */
  bounce: number;
  /** How wide the dark gap round the cap is, and the rim round that, in pixels. */
  gap: number;
  rim: number;
  /** How wide the cap's rounded shoulder is, in pixels. */
  shoulder: number;
  /** How hollow its top is. */
  hollow: number;
  /** How glossy it is. */
  shine: number;
  /** How far a pointer moves the light, 0 to 1. */
  lean: number;
  /** How heavy the shade on the page is, 0 to 1. */
  shade: number;
  /** How big one dot is, in pixels. */
  dot: number;
};

export const DITHER_MUTE_BUTTON: DitherMuteButtonTuning = { tall: 7, latch: 0.28, down: 60, back: 34, bounce: 0.45, gap: 2.5, rim: 4, shoulder: 8, hollow: 1, shine: 1, lean: 0.6, shade: 0.4, dot: 1.5 };

/** The light: above, and a little to the left. */
const HOME = { x: -0.35, y: -0.94 };
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/* ─── Button ────────────────────────────────────────────────────────────── */

export type DitherMuteButtonProps = {
  /** Leave out to have it keep its own. */
  muted?: boolean;
  defaultMuted?: boolean;
  onMutedChange?: (muted: boolean) => void;
  /** What it says on the cap. */
  label?: string;
  /** Goes before the words. */
  icon?: ReactNode;
  disabled?: boolean;
  tuning?: Partial<DitherMuteButtonTuning>;
  className?: string;
};

export function DitherMuteButton({ muted, defaultMuted = false, onMutedChange, label = "Mute", icon, disabled, tuning, className }: DitherMuteButtonProps) {
  const [own, setOwn] = useState(defaultMuted);
  const pressed = muted ?? own;
  const k = useMemo(() => ({ ...DITHER_MUTE_BUTTON, ...tuning }), [tuning]);
  const reduce = useReduceMotion();
  const button = useRef<HTMLButtonElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const plain = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const live = useRef({ k, reduce, disabled, pressed });
  const sim = useRef({ wake: () => {} });

  useLayoutEffect(() => {
    live.current = { k, reduce, disabled, pressed };
    sim.current.wake();
  });

  useEffect(() => {
    const el = button.current;
    const cv = canvas.current;
    const c = cv?.getContext("2d");
    const text = words.current;
    if (!el || !cv || !c || !text) return;
    const s = sim.current;
    let held = false;
    const want = { ...HOME };
    const light = { ...HOME };
    /** How far out it stands, 0 to 1, and how fast that's changing. */
    let up = live.current.pressed ? live.current.k.latch : 1;
    let speed = 0;
    // A reversible timeline lets a second tap interrupt the spread.
    const lightDuration = 240;
    const ignition = 60;
    let lightMs = live.current.pressed ? lightDuration : 0;
    let img: ImageData | null = null;
    let dark: boolean | null = null;
    let tones: Tones | null = null;

    const draw = () => {
      const { k, disabled } = live.current;
      const [W, H] = [el.offsetWidth, el.offsetHeight];
      if (!W || !H) return;
      const ratio = Math.min(3, window.devicePixelRatio || 1);
      const step = Math.max(1, Math.round(k.dot * ratio)) / ratio;
      const [cols, rows] = [Math.ceil((W + ROOM * 2) / step), Math.ceil((H + ROOM * 2) / step)];
      if (!img || cv.width !== cols || cv.height !== rows) {
        cv.width = cols;
        cv.height = rows;
        img = c.createImageData(cols, rows);
      }
      cv.style.width = `${cols * step}px`;
      cv.style.height = `${rows * step}px`;
      const night = document.documentElement.classList.contains("dark");
      if (!tones || dark !== night) {
        tones = { cap: CAP.tones.map(rgb), plate: PLATE[night ? "dark" : "light"].map(rgb), lamp: LAMP.map(rgb), ground: rgb(night ? "#000000" : "#2a2f45") };
        dark = night;
      }
      const scene: Metal = {
        W,
        H,
        round: 13,
        tall: k.tall,
        up: Math.min(1.12, Math.max(0, up)),
        gap: k.gap,
        rim: k.rim,
        shoulder: k.shoulder,
        hollow: k.hollow,
        shine: k.shine,
        lx: light.x,
        ly: light.y,
        lamp: Math.min(1, lightMs / ignition),
        spread: Math.max(0, (lightMs - ignition) / (lightDuration - ignition)),
        shade: disabled ? 0 : k.shade,
      };
      paint(img, step, scene, tones);
      c.putImageData(img, 0, 0);
      text.style.transform = `translateY(${(k.tall * (0.5 - scene.up)).toFixed(2)}px)`;
      if (plain.current) plain.current.style.opacity = "0";
    };

    let raf = 0;
    let last = 0;
    const step = (t: number) => {
      const { k, pressed } = live.current;
      const dt = Math.min(0.034, last ? (t - last) / 1000 : 0.016);
      last = t;
      const goal = held ? 0 : pressed ? k.latch : 1;
      const stiff = held ? k.down : k.back;
      const soft = 2 * stiff * (held ? 1 : 1 - k.bounce);
      for (let h = 0; h < 4; h++) {
        speed += ((goal - up) * stiff * stiff - speed * soft) * (dt / 4);
        up += speed * (dt / 4);
        // It can't go through the bottom.
        if (up < 0) {
          up = 0;
          speed = 0;
        }
      }
      const ease = 1 - Math.exp(-dt * 10);
      light.x += (want.x - light.x) * ease;
      light.y += (want.y - light.y) * ease;
      lightMs = pressed ? Math.min(lightDuration, lightMs + dt * 1000) : Math.max(0, lightMs - dt * 2000);
      const busy = Math.abs(goal - up) > 0.004 || Math.abs(speed) > 0.05 || Math.hypot(want.x - light.x, want.y - light.y) > 0.01 || lightMs !== (pressed ? lightDuration : 0);
      draw();
      raf = busy ? requestAnimationFrame(step) : 0;
      if (!raf) last = 0;
    };
    s.wake = () => {
      const { reduce, k, pressed } = live.current;
      if (!reduce) return void (raf ||= requestAnimationFrame(step));
      // It's still down or up, just not on the way.
      cancelAnimationFrame(raf);
      raf = last = speed = 0;
      up = held ? 0 : pressed ? k.latch : 1;
      lightMs = pressed ? lightDuration : 0;
      Object.assign(light, HOME);
      draw();
    };

    const put = (e: PointerEvent) => {
      if (e.pointerType === "touch" || live.current.disabled) return;
      const r = el.getBoundingClientRect();
      const x = HOME.x + ((e.clientX - r.left) / r.width - 0.5) * 2 * live.current.k.lean;
      const n = Math.hypot(x, HOME.y);
      want.x = x / n;
      want.y = HOME.y / n;
      s.wake();
    };
    const hold = (on: boolean) => {
      if (held === on) return;
      held = on;
      s.wake();
    };
    const leave = () => {
      Object.assign(want, HOME);
      held = false;
      s.wake();
    };
    const press = (e: PointerEvent) => {
      if (e.button || live.current.disabled) return;
      warmSound();
      hold(true);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") hold(e.type === "keydown" && !live.current.disabled);
    };
    const lift = () => hold(false);
    el.addEventListener("pointermove", put);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", press);
    el.addEventListener("keydown", key);
    el.addEventListener("keyup", key);
    el.addEventListener("blur", lift);
    window.addEventListener("pointerup", lift);
    window.addEventListener("pointercancel", lift);
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    const theme = new MutationObserver(() => draw());
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      theme.disconnect();
      el.removeEventListener("pointermove", put);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("keydown", key);
      el.removeEventListener("keyup", key);
      el.removeEventListener("blur", lift);
      window.removeEventListener("pointerup", lift);
      window.removeEventListener("pointercancel", lift);
      s.wake = () => {};
    };
  }, []);

  return (
    <button
      type="button"
      ref={button}
      disabled={disabled}
      aria-pressed={pressed}
      onClick={() => {
        cue("tap", { pitch: -2 });
        setOwn(!pressed);
        onMutedChange?.(!pressed);
      }}
      className={cn(
        "relative isolate inline-flex h-[68px] max-w-full shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-[20px] px-8 text-[22px] leading-none font-medium whitespace-nowrap select-none outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)] disabled:cursor-default disabled:opacity-45",
        className,
      )}
      style={{ color: CAP.ink }}
    >
      {/* What the page is served with, until the dots are down. */}
      <span ref={plain} aria-hidden className="absolute inset-1 -z-10 rounded-[inherit]" style={{ background: CAP.tones[3] }} />
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute -z-10 max-w-none [image-rendering:pixelated]" style={{ left: -ROOM, top: -ROOM }} />
      {/* Cut into the cap, so one edge of them catches the light or the shade. */}
      <span
        ref={words}
        className="mx-2.5 flex items-center gap-2"
        style={{
          fontFamily: "var(--font-geist-pixel, ui-monospace, monospace)",
          textShadow: CAP.edge,
        }}
      >
        {icon && (
          <span aria-hidden className="text-[19px]">
            {icon}
          </span>
        )}
        {label}
      </span>
    </button>
  );
}
