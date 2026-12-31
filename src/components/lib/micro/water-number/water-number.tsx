"use client";

import { animate, motion, useMotionValue } from "motion/react";
import { Minus, Plus } from "lucide-react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";
import { Water, WATER_BITS } from "./water";

export type WaterNumberProps = {
  label: string;
  value?: number;
  defaultValue?: number;
  onValueChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  /** Said after the number: "ml". */
  unit?: string;
  /** How rough the water gets. 0 is a millpond. */
  slosh?: number;
  className?: string;
};

/** Held this long before it starts to run, then from one gap between steps down to the other. In ms. */
const WAIT = 340;
const SLOW = 130;
const QUICK = 26;
/** Seconds of holding before it is at full speed. */
const RAMP = 1.8;

/**
 * A number field that fills up with water. The number is the level of the water behind it: hold plus and it
 * pours in, faster the longer you hold, and it rocks when you stop. Fill it to the top and it
 * slaps against the lid. You can type in it, and arrow keys work.
 */
export function WaterNumber({
  label,
  value,
  defaultValue = 0,
  onValueChange,
  min = 0,
  max = 100,
  step = 1,
  unit,
  slosh = 1,
  className,
}: WaterNumberProps) {
  const reduce = useReduceMotion();
  const id = React.useId();
  const [own, setOwn] = React.useState(defaultValue);
  const now = value ?? own;
  const [typed, setTyped] = React.useState<string | null>(null);
  const places = (String(step).split(".")[1] ?? "").length;

  const boxRef = React.useRef<HTMLDivElement>(null);
  const frontRef = React.useRef<SVGPathElement>(null);
  const backRef = React.useRef<SVGPathElement>(null);
  const shineRef = React.useRef<SVGPathElement>(null);
  const pourRef = React.useRef<SVGPathElement>(null);
  const bitsRef = React.useRef<SVGGElement>(null);
  const water = React.useRef<Water | null>(null);
  const share = (now - min) / (max - min || 1);
  const shareRef = React.useRef(share);
  const hop = useMotionValue(0);
  // The number floats in it.
  const bob = useMotionValue(0);
  const tip = useMotionValue(0);

  React.useLayoutEffect(() => {
    const box = boxRef.current!;
    const it = new Water(
      {
        front: frontRef.current!,
        back: backRef.current!,
        shine: shineRef.current!,
        pour: pourRef.current!,
        bits: [...bitsRef.current!.children] as SVGCircleElement[],
      },
      reduce,
      (lift, slope) => {
        bob.set(Math.max(-7, Math.min(7, lift * 0.55)));
        tip.set(Math.max(-7, Math.min(7, slope * 0.5)));
      },
    );
    water.current = it;
    it.set(shareRef.current, true);
    const read = () => it.size(box.offsetWidth, box.offsetHeight);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(box);
    return () => {
      watch.disconnect();
      it.stop();
      water.current = null;
    };
  }, [reduce, bob, tip]);
  React.useEffect(() => {
    shareRef.current = share;
    water.current?.set(share);
  }, [share]);

  /** What a step does to it. More comes in at the right, under the plus, and less goes out at the left. */
  const stir = (way: number, rough = 1) => {
    const it = water.current;
    if (!it) return;
    const force = slosh * rough;
    if (way > 0) {
      it.push(it.width - 30, 115 * force, 2.6);
      it.bubble(it.width - 34);
      if (Math.random() < 0.5 * force) it.splash(it.width - 30, 1, 110);
    } else {
      it.push(30, 95 * force, 3.4);
    }
    it.tip(way * 13 * force);
  };

  const latest = React.useRef(now);
  React.useLayoutEffect(() => {
    latest.current = now;
  }, [now]);
  const set = (next: number) => {
    const to = Math.max(min, Math.min(max, Number(next.toFixed(places))));
    if (to === latest.current) return false;
    latest.current = to;
    if (value === undefined) setOwn(to);
    onValueChange?.(to);
    return true;
  };

  /** One step up or down. Answers whether there was anywhere to go. */
  const go = (way: 1 | -1, by = 1) => {
    setTyped(null);
    const moved = set(latest.current + way * step * by);
    if (!moved) return false;
    const end = latest.current === (way > 0 ? max : min);
    if (end) {
      // Up against the lid, or the last of it out.
      const it = water.current;
      stir(way, 1.6);
      if (it && way > 0) {
        // It slaps the lid all along, and what is thrown up comes back down.
        it.tip(70 * slosh);
        it.push(it.width * 0.5, 190 * slosh, 7);
        it.splash(it.width * 0.25, 5, 170 * Math.min(1.4, slosh));
        it.splash(it.width * 0.75, 6, 170 * Math.min(1.4, slosh));
      }
      // The water hits the lid and takes the whole thing up with it.
      if (way > 0 && !reduce && slosh) animate(hop, 0, { type: "spring", stiffness: 260, damping: 11, velocity: -95 * slosh });
      cue(way > 0 ? "success" : "close", { emphasis: "subtle" });
    } else {
      stir(way);
      cue("tap", { emphasis: "subtle" });
    }
    return !end;
  };

  const timer = React.useRef(0);
  const stop = React.useCallback(() => {
    window.clearTimeout(timer.current);
    water.current?.pour(0);
  }, []);
  React.useEffect(() => stop, [stop]);
  const hold = (way: 1 | -1) => {
    stop();
    if (!go(way)) return;
    const from = performance.now() + WAIT;
    const run = () => {
      // Held down it runs in a stream, thicker as it goes faster.
      const k = Math.min(1, (performance.now() - from) / (RAMP * 1000));
      if (way > 0) water.current?.pour(2 + k * 3);
      if (go(way)) timer.current = window.setTimeout(run, SLOW + (QUICK - SLOW) * k * (2 - k));
      else water.current?.pour(0);
    };
    timer.current = window.setTimeout(run, WAIT);
  };

  const commit = () => {
    if (typed === null) return;
    const next = Number(typed.replace(",", "."));
    if (typed.trim() && Number.isFinite(next)) {
      const before = latest.current;
      if (set(next)) stir(Math.sign(next - before), 2.4);
    }
    setTyped(null);
  };

  const button = (way: 1 | -1) => {
    const spent = way > 0 ? now >= max : now <= min;
    const Icon = way > 0 ? Plus : Minus;
    return (
      <button
        type="button"
        // The field itself has the arrow keys, so these are only for pointers.
        tabIndex={-1}
        aria-label={way > 0 ? "More" : "Less"}
        aria-controls={id}
        aria-disabled={spent || undefined}
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          hold(way);
        }}
        onPointerUp={stop}
        onPointerCancel={stop}
        onLostPointerCapture={stop}
        onContextMenu={(event) => event.preventDefault()}
        // From a screen reader, which presses without a pointer.
        onClick={(event) => event.detail === 0 && go(way)}
        className="relative grid size-11 shrink-0 cursor-pointer touch-none place-items-center rounded-xl text-(--lib-ink) transition-[opacity,scale,background-color] duration-150 select-none [-webkit-tap-highlight-color:transparent] hover:bg-[color-mix(in_oklab,var(--lib-ink)_7%,transparent)] not-aria-disabled:hover:micro-tint active:scale-92 aria-disabled:cursor-default aria-disabled:opacity-30 aria-disabled:hover:bg-transparent"
      >
        <Icon aria-hidden className="size-[18px]" strokeWidth={2.25} />
      </button>
    );
  };

  const shown = typed ?? now.toFixed(places);
  return (
    <div className={cn("w-full max-w-[280px] text-(--lib-ink)", className)}>
      <label htmlFor={id} className="mb-2 block text-[14px] leading-5 font-medium">
        {label}
      </label>
      <motion.div
        ref={boxRef}
        style={{ y: hop }}
        onPointerMove={(event) => {
          // Draw a finger across the top of it and it ripples.
          const it = water.current;
          if (!it || !slosh) return;
          const box = event.currentTarget.getBoundingClientRect();
          const x = event.clientX - box.left;
          if (Math.abs(event.clientY - box.top - it.surface(x)) < 13)
            it.push(x, Math.min(26, Math.hypot(event.movementX, event.movementY) * 5) * slosh, 1.8);
        }}
        className="relative flex h-[84px] items-center gap-1 rounded-[24px] [--water-deep:#1d7df2] [--water-shine:#ffffffd9] [--water:#5cb6ff] dark:[--water-deep:#0b5fd6] dark:[--water-shine:#b5deff] dark:[--water:#2e93ff] micro-raised [--raised:6%] px-2 outline-3 outline-offset-0 outline-transparent has-[input:focus-visible]:outline-[color-mix(in_oklab,var(--lib-ink)_16%,transparent)]"
      >
        <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]">
          <svg className="absolute inset-0 size-full">
            <defs>
              <linearGradient id={`${id}deep`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" style={{ stopColor: "var(--water)", stopOpacity: 0.72 }} />
                <stop offset="1" style={{ stopColor: "var(--water-deep)", stopOpacity: 0.92 }} />
              </linearGradient>
            </defs>
            <path ref={backRef} className="fill-(--water) opacity-35" />
            <path ref={pourRef} className="fill-(--water) opacity-80" />
            <path ref={frontRef} fill={`url(#${id}deep)`} />
            <path ref={shineRef} fill="none" strokeWidth={1.5} className="stroke-(--water-shine)" />
            <g ref={bitsRef}>
              {Array.from({ length: WATER_BITS }, (_, i) => (
                <circle key={i} r={0} />
              ))}
            </g>
          </svg>
        </span>
        {button(-1)}
        <motion.div className="relative flex min-w-0 flex-1 items-baseline justify-center gap-1" style={{ y: bob, rotate: tip }}>
          <input
            id={id}
            role="spinbutton"
            inputMode={places ? "decimal" : "numeric"}
            autoComplete="off"
            aria-valuenow={now}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuetext={unit ? `${now} ${unit}` : undefined}
            value={shown}
            onChange={(event) => setTyped(event.target.value.replace(/[^\d.,-]/g, "").slice(0, 9))}
            onFocus={(event) => event.target.select()}
            onBlur={commit}
            onKeyDown={(event) => {
              const keys: Record<string, () => void> = {
                ArrowUp: () => go(1, event.shiftKey ? 10 : 1),
                ArrowDown: () => go(-1, event.shiftKey ? 10 : 1),
                PageUp: () => go(1, 10),
                PageDown: () => go(-1, 10),
                Enter: commit,
                Escape: () => setTyped(null),
              };
              if (!keys[event.key] || (event.key === "Escape" && typed === null)) return;
              event.preventDefault();
              if (event.key.startsWith("Arrow") || event.key.startsWith("Page")) commit();
              keys[event.key]();
            }}
            className="min-w-0 appearance-none bg-transparent p-0 text-center text-[28px] leading-9 font-semibold tracking-[-0.02em] text-(--lib-ink) tabular-nums outline-none selection:bg-[color-mix(in_oklab,var(--lib-ink)_18%,transparent)]"
            style={{ width: `${Math.max(1, shown.length) + 0.3}ch` }}
          />
          {unit && <span className="text-[14px] font-medium text-[color-mix(in_oklab,var(--lib-ink)_72%,transparent)]">{unit}</span>}
        </motion.div>
        {button(1)}
      </motion.div>
    </div>
  );
}
