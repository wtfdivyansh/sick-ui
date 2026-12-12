"use client";

import { play as cue } from "cuelume";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "../../../lib/utils";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { Button } from "@ui-sdk/react/button";

// A header whose active marker is circled in ink, as if by hand: an irregular loop
// with a wavering, tapering stroke and a slightly rough edge. Choose another link and
// the pen never lifts: the stroke draws on from the end of the circle, heads for the
// new link and circles it, while its tail follows behind, taking up the old circle,
// and the ink it leaves dries back and soaks into the page. Clicking mid-stroke sends
// the pen on from wherever its tip is.

/* ─── Config ────────────────────────────────────────────────────────────── */

export type InkNavTransitions = {
  /** Extra seconds the pen takes for every 100px between links. */
  travel: number;
  /** Seconds to draw a loop. */
  draw: number;
  /** Seconds the ink left behind takes to soak away. */
  soak: number;
  /** Width of the pen at full pressure, in px. */
  stroke: number;
  /** How irregular the loop is (0 a clean ellipse … 1 very wobbly). */
  wobble: number;
  /** How rough the ink's edge is. */
  rough: number;
  /** Room between the label and the loop, in px. */
  padding: number;
};

export const INK_NAV_TRANSITIONS: InkNavTransitions = {
  travel: 0.16,
  draw: 0.55,
  soak: 1.1,
  stroke: 2.6,
  wobble: 0.85,
  rough: 1.4,
  padding: 10,
};

/** Kept for the earlier name. */
export type ThreadNavTransitions = InkNavTransitions;
export const THREAD_NAV_TRANSITIONS = INK_NAV_TRANSITIONS;

const FONT = "font-[family-name:var(--font-inter)]";
const FOCUS = "outline-none focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:4px]";
const DEFAULT_ITEMS = ["Overview", "Projects", "Team", "Pricing", "Docs"];

/* ─── Geometry ──────────────────────────────────────────────────────────── */

type Box = { cx: number; cy: number; w: number; h: number };
type Pt = [number, number];
const TAU = Math.PI * 2;
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const smooth = (t: number) => t * t * (3 - 2 * t);

/** A hand-drawn loop round a box: starts top-left, runs clockwise a little past once, never quite an ellipse. */
function loopPath(b: Box, pad: number, wobble: number) {
  const p1 = Math.random() * TAU;
  const p2 = Math.random() * TAU;
  const tilt = (Math.random() - 0.5) * 0.14;
  const turns = 1.04 + Math.random() * 0.1;
  const start = -0.8 * Math.PI + (Math.random() - 0.5) * 0.4;
  const rx = b.w / 2 + pad + 5;
  const ry = b.h / 2 + pad * 0.75;
  const n = 120;
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * turns;
    const th = start + u * TAU;
    // two slow waves, and a spiral outward so the overlap doesn't land on the start
    const r = 1 + wobble * (0.08 * Math.sin(2 * th + p1) + 0.05 * Math.sin(3 * th + p2)) + 0.07 * u;
    const x = Math.cos(th) * rx * r;
    const y = Math.sin(th) * ry * r;
    pts.push([b.cx + x * Math.cos(tilt) - y * Math.sin(tilt), b.cy + x * Math.sin(tilt) + y * Math.cos(tilt)]);
  }
  return pts;
}

const norm = ([x, y]: Pt): Pt => {
  const l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/* ─── The component ─────────────────────────────────────────────────────── */

export type InkNavProps = {
  items?: string[];
  defaultActive?: number;
  transitions?: Partial<InkNavTransitions>;
  brand?: string;
  className?: string;
  onChange?: (index: number) => void;
};

export function InkNav({ items = DEFAULT_ITEMS, defaultActive = 0, transitions, brand = "Loom", className, onChange }: InkNavProps) {
  const m = useMemo(() => ({ ...INK_NAV_TRANSITIONS, ...transitions }), [transitions]);
  const reduce = useReduceMotion();
  const uid = useId().replace(/:/g, "");
  const [active, setActive] = useState(defaultActive);

  const nav = useRef<HTMLElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const layer = useRef<SVGGElement>(null);
  const cfg = useRef(m);
  const live = useRef({ active, reduce });
  useEffect(() => {
    cfg.current = m;
    live.current = { active, reduce };
  });

  /* the ink: one stroke the pen never lifts. Its head draws on to the next link and circles it; its tail follows, and where the tail has passed the ink dries back into the page */
  useEffect(() => {
    const el = nav.current;
    const g = layer.current;
    if (!el || !g) return;
    let boxes: Box[] = [];
    const measure = () => {
      const r = el.getBoundingClientRect();
      boxes = links.current.map((a) => {
        const label = a?.querySelector("span") ?? a;
        if (!label) return { cx: 0, cy: 0, w: 0, h: 0 };
        const b = label.getBoundingClientRect();
        return { cx: b.left - r.left + b.width / 2, cy: b.top - r.top + b.height / 2, w: b.width, h: b.height };
      });
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    links.current.forEach((a) => a && ro.observe(a));
    measure();

    const ink = document.createElementNS("http://www.w3.org/2000/svg", "path");
    ink.setAttribute("fill", "var(--lib-ink)");
    g.appendChild(ink);

    // the track the stroke runs along, with each point's distance along it and when the tail passed it
    let pts: Pt[] = [];
    let cum: number[] = [];
    let passed: number[] = [];
    let head = 0;
    let tail = 0;
    let move: null | { t0: number; dur: number; h0: number; h1: number; t0s: number; t1s: number } = null;
    let on = -1;
    const seed = Math.random() * 10;

    const lay = (next: Pt[], keep: { pts: Pt[]; passed: number[] }) => {
      pts = [...keep.pts, ...next];
      passed = [...keep.passed, ...next.map(() => Infinity)];
      cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    };
    const indexAt = (s: number) => {
      let lo = 0;
      let hi = cum.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (cum[mid] < s) lo = mid;
        else hi = mid;
      }
      return cum[hi] <= s ? hi : lo;
    };
    /** The pen's way from where it is to a new loop: it carries on in the direction it was going, then curves into the loop's start. */
    const connector = (from: Pt, dir: Pt, to: Pt, toDir: Pt) => {
      const d = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const reach = Math.max(14, d * 0.38);
      // it dips under the row on the way, so the line runs beneath the labels between rather than through them
      const dip = Math.min(30, 12 + d * 0.06);
      const P1: Pt = [from[0] + dir[0] * reach, from[1] + dir[1] * reach + dip];
      const P2: Pt = [to[0] - toDir[0] * reach, to[1] - toDir[1] * reach + dip];
      const n = Math.max(8, Math.round(d / 3));
      const out: Pt[] = [];
      for (let i = 1; i < n; i++) {
        const u = i / n;
        const iu = 1 - u;
        out.push([
          iu * iu * iu * from[0] + 3 * iu * iu * u * P1[0] + 3 * iu * u * u * P2[0] + u * u * u * to[0],
          iu * iu * iu * from[1] + 3 * iu * iu * u * P1[1] + 3 * iu * u * u * P2[1] + u * u * u * to[1],
        ]);
      }
      return out;
    };

    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const now = performance.now() / 1000;
      const k = cfg.current;
      const { active: target, reduce: still } = live.current;
      if (!boxes.length || !boxes[target]?.w) return;

      /* a new link: the head draws on from wherever it is; the tail will follow it to the new loop's start */
      if (target !== on) {
        const loop = loopPath(boxes[target], k.padding, k.wobble);
        if (on < 0 || still || !pts.length) {
          lay(loop, { pts: [], passed: [] });
          head = still ? cum[cum.length - 1] : 0;
          tail = 0;
          move = still ? null : { t0: now, dur: k.draw, h0: 0, h1: cum[cum.length - 1], t0s: 0, t1s: 0 };
        } else {
          // keep the ink that's still on the page (the stroke, and any trail still drying), and lay the way on from the pen's tip
          const hi = indexAt(head);
          let lo = 0;
          while (lo < hi && now - passed[lo] > k.soak) lo++;
          const keepPts = pts.slice(lo, hi + 1);
          const keepPassed = passed.slice(lo, hi + 1);
          const offset = cum[lo];
          const tip = keepPts[keepPts.length - 1];
          const prev = keepPts[Math.max(0, keepPts.length - 4)];
          const dir = norm([tip[0] - prev[0], tip[1] - prev[1]]);
          const toDir = norm([loop[1][0] - loop[0][0], loop[1][1] - loop[0][1]]);
          const way = connector(tip, dir, loop[0], toDir);
          const h0 = cum[hi] - offset;
          const t0s = Math.max(0, tail - offset);
          lay([...way, ...loop], { pts: keepPts, passed: keepPassed });
          const loopStart = cum[keepPts.length + way.length];
          const dist = Math.hypot(loop[0][0] - tip[0], loop[0][1] - tip[1]);
          head = h0;
          tail = t0s;
          move = { t0: now, dur: k.draw + (dist / 100) * k.travel, h0, h1: cum[cum.length - 1], t0s, t1s: loopStart };
        }
        on = target;
      }

      /* the move: the head draws ahead; the tail sets off a beat later and arrives at the new loop's start as the head closes it */
      if (move) {
        const f = Math.min(1, (now - move.t0) / move.dur);
        head = move.h0 + (move.h1 - move.h0) * easeInOut(f);
        const lag = Math.min(0.35, 0.12 / Math.max(0.2, move.dur));
        const ft = Math.min(1, Math.max(0, (f - lag) / (1 - lag)));
        tail = move.t0s + (move.t1s - move.t0s) * easeInOut(ft);
        if (f >= 1) move = null;
      }
      for (let i = 0; i < cum.length && cum[i] < tail; i++) if (passed[i] === Infinity) passed[i] = now;

      /* draw: the trail drying behind the tail, the stroke itself, and its tip lifting off */
      const hi = indexAt(head);
      let lo = 0;
      while (lo < hi && now - passed[lo] > k.soak) lo++;
      if (hi - lo < 1) {
        ink.setAttribute("d", "");
        return;
      }
      const left: Pt[] = [];
      const right: Pt[] = [];
      for (let i = lo; i <= hi; i++) {
        const a = pts[Math.max(lo, i - 1)];
        const b = pts[Math.min(hi, i + 1)];
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / d;
        const ny = (b[0] - a[0]) / d;
        let w: number;
        if (passed[i] !== Infinity) {
          // behind the tail: drying back, thinner the longer it's been
          const dry = 1 - (now - passed[i]) / Math.max(0.05, k.soak);
          w = 0.92 * Math.max(0, dry) ** 1.5;
        } else {
          // the stroke: pressure along it, wavering, and lifting off toward the tip
          const tipLift = smooth(Math.min(1, (head - cum[i]) / 22));
          const start = cum[i] < 30 && tail <= 0 ? smooth(Math.min(1, cum[i] / 12)) : 1;
          w = (0.9 + 0.16 * Math.sin(cum[i] * 0.09 + seed) * Math.sin(cum[i] * 0.031 + seed * 2)) * (0.25 + 0.75 * tipLift) * start;
        }
        w *= k.stroke / 2;
        left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
        right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
      }
      const fmt = (p: Pt) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
      ink.setAttribute("d", `M${left.map(fmt).join("L")}L${right.reverse().map(fmt).join("L")}Z`);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      ink.remove();
    };
  }, [items.length]);

  const choose = (i: number) => {
    if (i !== active) cue("select", { direction: i > active ? "forward" : "back" });
    setActive(i);
    onChange?.(i);
  };

  return (
    <header className={cn(FONT, "flex w-full max-w-[720px] items-center justify-between gap-6 px-2 py-3", className)}>
      <span className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-[var(--lib-ink)]">
        <svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden>
          <path d="M4 14c3-6 6-8 12-8M4 6c4 1 7 4 9 9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {brand}
      </span>

      <nav ref={nav} aria-label="Main" className="relative flex items-center gap-1 overflow-visible">
        <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs>
            {/* a little grain on the ink's edge, as from a real nib on paper */}
            <filter id={`${uid}-ink`} x="-10%" y="-30%" width="120%" height="160%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale={m.rough} xChannelSelector="R" yChannelSelector="G" />
            </filter>
          </defs>
          <g ref={layer} filter={m.rough > 0 ? `url(#${uid}-ink)` : undefined} />
        </svg>
        {items.map((label, i) => {
          const on = i === active;
          return (
            <a
              key={label}
              href={`#${label.toLowerCase()}`}
              ref={(el) => {
                links.current[i] = el;
              }}
              aria-current={on ? "page" : undefined}
              onClick={(e) => {
                e.preventDefault();
                choose(i);
              }}
              className={cn(
                "relative rounded-full px-3.5 py-2 text-[14px] transition-colors duration-200",
                on ? "font-medium text-[var(--lib-ink)]" : "text-[var(--lib-muted)] hover:text-[var(--lib-ink)]",
                FOCUS,
              )}
            >
              <span>{label}</span>
            </a>
          );
        })}
      </nav>

      <Button
        data-cuelume-tap=""
        className={cn("h-8 cursor-pointer rounded-full bg-[var(--lib-tray)] px-3.5 text-[13px] font-medium text-[var(--lib-ink)] transition-colors hover:bg-[var(--control-hover)]", FOCUS)}
      >
        Sign in
      </Button>
    </header>
  );
}

/** Kept for the earlier name. */
export const ThreadNav = InkNav;
