"use client";

import { play as cue } from "@anaarsonist/ruido";
import { useBind } from "@anaarsonist/ruido/react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import Scritto from "@scritto/react";
import useMeasure from "react-use-measure";
import { PiStarFill } from "react-icons/pi";
import { SiGithub } from "react-icons/si";
import { cn } from "../../../lib/utils";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { Face } from "./face";
import { createGoo, MOST, type Ball } from "./goo";
import { Button } from "@ui-sdk/react/button";

// Stargazers. Everyone who starred a repo, coming out of the star.
//
//   out      each one swells out of the star as an orb of its liquid, hiding who's inside, and snaps free
//   burst    where it lands it bursts into a splash, and the face is revealed through it
//   press    the star for a few more
//   drag     someone and a bubble grows round them. Take them to the star and it swallows them
//
// One loop moves everything. The goo's a shader; the people are ordinary buttons on top of it.
//
// Give it onRepoChange and the repo's name is editable: click it, type owner/name, press Enter.

/* ─── Public API ────────────────────────────────────────────────────────── */

export type Stargazer = { name: string; /** A picture's address. Without one, they get a face. */ avatar?: string; href?: string };
export type StarTuning = {
  /** How big the star and the people are. */
  star: number; person: number;
  /** How sticky it is. */
  goo: number;
  /** Seconds between one and the next, to swell, and to drift away. */
  every: number; swell: number; drift: number;
  /** How many drops an orb bursts into, and how hard they bounce. */
  drops: number; bounce: number;
  /** How much they bob, and how far they shy from the pointer. */
  bob: number; shy: number;
  /** Seconds between new ones, once everyone's out. 0 for never. */
  more: number;
};
export const STARS: StarTuning = { star: 84, person: 20, goo: 29, every: 0.16, swell: 0.35, drift: 1.3, drops: 7, bounce: 1, bob: 4, shy: 16, more: 5 };
export type StarColor = "gold" | "mint" | "grape" | "coral";
export type StargazersProps = {
  /** owner/name */
  repo: string;
  stars: number;
  /** Who. More than are shown at once is fine: they take turns. */
  people: Stargazer[];
  /** How many at once. */
  show?: number;
  href?: string;
  color?: StarColor;
  tuning?: Partial<StarTuning>;
  /** Makes the repo's name editable; called with the new owner/name. */
  onRepoChange?: (repo: string) => void;
  className?: string;
};

const FOCUS = "outline-none focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:3px]";
const COLORS: Record<StarColor, { light: number[]; mid: number[]; dark: number[]; css: string }> = {
  gold: { light: [1, 0.89, 0.47], mid: [1, 0.745, 0.11], dark: [0.89, 0.49, 0], css: "#f0a400" },
  mint: { light: [0.66, 1, 0.82], mid: [0.2, 0.85, 0.58], dark: [0.02, 0.56, 0.42], css: "#17b37f" },
  grape: { light: [0.87, 0.76, 1], mid: [0.64, 0.42, 1], dark: [0.38, 0.16, 0.85], css: "#8a4fff" },
  coral: { light: [1, 0.78, 0.7], mid: [1, 0.46, 0.36], dark: [0.84, 0.2, 0.2], css: "#ff5f4c" },
};
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const soft = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

type Phase = "in" | "wait" | "out" | "home" | "held" | "eaten";
type Body = { phase: Phase; t: number; delay: number; x: number; y: number; vx: number; vy: number; s: number; vs: number; film: number; from: number; seed: number };
type Spot = { x: number; y: number; r: number };

const PERSON = "group/person absolute top-0 left-0 cursor-grab touch-none will-change-transform active:cursor-grabbing";
const TAG =
  "origin-top scale-80 [translate:-50%_-6px] opacity-0 [transition:opacity_.15s,translate_.2s_cubic-bezier(.22,1,.36,1),scale_.2s_cubic-bezier(.22,1,.36,1)] group-hover/person:scale-100 group-hover/person:[translate:-50%_0] group-hover/person:opacity-100 group-focus-visible/person:scale-100 group-focus-visible/person:[translate:-50%_0] group-focus-visible/person:opacity-100 group-active/person:opacity-0 motion-reduce:[transition:none]";

/** A ring off someone as they're let out. From an orb (`liquid`) the face also opens out of the
    middle as the liquid splashes away. */
function pop(person: HTMLElement, liquid: boolean) {
  const ring = person.querySelector("[data-ripple]"), face = person.querySelector("[data-face]");
  ring?.animate(
    [{ scale: 1, opacity: 0.8, borderWidth: liquid ? "4px" : "2px" }, { scale: 1.7, opacity: 0, borderWidth: liquid ? "4px" : "2px" }],
    { duration: liquid ? 600 : 500, easing: "cubic-bezier(.2,.7,.3,1)" },
  );
  if (!liquid) return;
  const easing = "cubic-bezier(.2,.8,.25,1)";
  face?.animate(
    [{ clipPath: "circle(0% at 50% 50%)", filter: "saturate(1.6) brightness(1.2)", easing }, { filter: "none", offset: 0.6, easing }, { clipPath: "circle(75% at 50% 50%)", filter: "none" }],
    550,
  );
}

/** Places for everyone: a sunflower, opened out to fill the space, and kept off the star and its name. */
function seats(n: number, w: number, h: number, cx: number, cy: number, R: number, size: number): Spot[] {
  const out: Spot[] = Array.from({ length: n }, (_, i) => {
    const a = i * 2.39996 - 1.2, k = Math.sqrt((i + 3.2) / (n + 2.2)), r = size * (0.82 + (((i * 7) % 5) / 4) * 0.42);
    return { x: cx + Math.cos(a) * k * (w / 2 - size * 1.5), y: cy + Math.sin(a) * k * (h / 2 - size * 1.5), r };
  });
  // the star, and the words under it
  const bx = Math.max(R * 1.5, 138), top = R * 1.55, low = R + 112;
  // as far apart as there's room for
  const room = Math.sqrt((w * h - Math.PI * bx * ((top + low) / 2)) / n) * 0.92;
  for (let it = 0; it < 260; it++) {
    const heat = 1 - it / 320;
    for (let i = 0; i < n; i++) {
      const a = out[i];
      for (let j = i + 1; j < n; j++) {
        const b = out[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = Math.max(a.r + b.r + size * 0.4, room + a.r + b.r - size * 2);
        if (d < gap) { const k = ((gap - d) / d / 2) * 0.6 * heat; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k; }
      }
      const mid = cy + (low - top) / 2, ex = bx + a.r, ey = (low + top) / 2 + a.r, q = Math.hypot((a.x - cx) / ex, (a.y - mid) / ey);
      if (q < 1) { const k = 1 / Math.max(0.05, q); a.x = cx + (a.x - cx) * k; a.y = mid + (a.y - mid) * k; }
      const pad = a.r + size * 0.5;
      a.x = clamp(a.x, pad, w - pad); a.y = clamp(a.y, pad, h - pad);
    }
  }
  return out;
}

export function Stargazers({ repo, stars, people, show = 26, href, color = "gold", tuning, onRepoChange, className }: StargazersProps) {
  const reduce = useReduceMotion();
  const [measure, { width: W, height: H }] = useMeasure({ offsetSize: true });
  const tight = W < 520;
  const t = { ...STARS, ...tuning };
  const count = Math.min(tight ? Math.min(16, show) : show, people.length);
  const R = t.star * (tight ? 0.74 : 1), size = t.person * (tight ? 0.8 : 1);
  const cx = W / 2, cy = H * 0.45;
  const [who, setWho] = useState<number[]>(() => Array.from({ length: show }, (_, i) => i));
  const [landed, setLanded] = useState(0);
  const places = useMemo(() => (W && H ? seats(count, W, H, W / 2, H * 0.45, R, size) : []), [count, W, H, R, size]);

  const canvas = useRef<HTMLCanvasElement>(null);
  const els = useRef<(HTMLElement | null)[]>([]);
  const bodies = useRef<Body[]>([]);
  const drops = useRef<{ x: number; y: number; vx: number; vy: number; r: number; age: number; film: number }[]>([]);
  const heart = useRef({ x: 0, y: 0, vx: 0, vy: 0, s: 0, vs: 0, turn: -0.5, vt: 0 }); // how the star's been knocked about
  const mouse = useRef({ x: -999, y: -999 });
  const next = useRef(count);
  const drag = useRef<{ i: number; x: number; y: number; px: number; py: number; dx: number; dy: number; moved: boolean } | null>(null);
  const live = useRef({ W, H, cx, cy, R, size, places, t, reduce, color, people });
  useLayoutEffect(() => { live.current = { W, H, cx, cy, R, size, places, t, reduce, color, people }; });

  const fresh = (i: number, delay: number): Body => ({ phase: "wait", t: 0, delay, x: 0, y: 0, vx: 0, vy: 0, s: 0, vs: 0, film: 0, from: 0, seed: i * 1.7 });

  /** Sends whoever's next out to this seat. */
  const relay = useRef((i: number, wait: number) => { void i; void wait; });
  useLayoutEffect(() => {
    relay.current = (i, wait) => {
      const b = bodies.current[i];
      if (!b || b.phase !== "home") return;
      Object.assign(b, { phase: "in", t: 0, delay: wait });
    };
  });
  const swap = useRef((i: number) => { void i; });
  useLayoutEffect(() => {
    swap.current = (i) => {
      if (people.length <= count) return;
      const n = next.current++ % people.length;
      setWho((w) => (w.includes(n) && w.indexOf(n) < count ? w : w.map((x, j) => (j === i ? n : x))));
    };
  });

  const ready = places.length > 0;
  useEffect(() => {
    if (!ready) return;
    const el = canvas.current!;
    let goo: ReturnType<typeof createGoo> = null;
    try { goo = createGoo(el); } catch (e) { console.warn(e); }
    const n = live.current.places.length;
    bodies.current = Array.from({ length: n }, (_, i) => fresh(i, 0.7 + i * live.current.t.every));
    drops.current = [];
    let id = 0, last = performance.now(), time = 0, lull = 0, seen = true, night = document.documentElement.classList.contains("dark"), pops = 0;
    const still = reduce;
    if (still) bodies.current.forEach((b, i) => { const p = live.current.places[i]; Object.assign(b, { phase: "home", x: p.x, y: p.y, s: 1 }); });
    queueMicrotask(() => setLanded(still ? n : 0));
    heart.current.s = still ? 0 : -1;

    const burst = (x: number, y: number, r: number, i: number, liquid = false) => {
      const { t: o } = live.current;
      // a soap bubble pops into a few fine drops; an orb bursts into a splash of thick liquid
      const many = liquid ? Math.round(o.drops * 1.8) + 3 : o.drops;
      for (let k = 0; k < many; k++) {
        const a = (k / many) * Math.PI * 2 + Math.sin(i * 9 + k), v = (liquid ? 170 : 130) + (liquid ? 190 : 120) * Math.abs(Math.sin(k * 7.3 + i));
        drops.current.push({ x: x + Math.cos(a) * r * (liquid ? 0.5 : 1), y: y + Math.sin(a) * r * (liquid ? 0.5 : 1), vx: Math.cos(a) * v, vy: Math.sin(a) * v - (liquid ? 90 : 30), r: liquid ? 3.5 + 5 * Math.abs(Math.sin(k * 3.1 + i)) : 2.4 + 3 * Math.abs(Math.sin(k * 3.1 + i)), age: 0, film: liquid ? 0 : 0.75 });
      }
      const p = els.current[i];
      if (p && !live.current.reduce) pop(p, liquid);
    };

    const step = (dt: number) => {
      const { W: w, H: h, cx: X, cy: Y, R: rad, places: seat, t: o, reduce: calm } = live.current;
      time += dt;
      const c = heart.current;
      const sp = (k: "x" | "y", v: "vx" | "vy") => { c[v] += (-c[k] * 190 - c[v] * 13) * dt; c[k] += c[v] * dt; };
      sp("x", "vx"); sp("y", "vy");
      c.vs += (-c.s * 230 - c.vs * 11) * dt; c.s += c.vs * dt;
      c.vt += (-c.turn * 60 - c.vt * 6) * dt; c.turn += c.vt * dt;
      const balls: Ball[] = [];
      let idle = true;
      bodies.current.forEach((b, i) => {
        const p = seat[i], node = els.current[i];
        if (!p || !node) return;
        const br = p.r + 9, dx = p.x - X, dy = p.y - Y, D = Math.hypot(dx, dy) || 1;
        let ux = dx / D, uy = dy / D;
        // anyone going down leaves by the side, and goes round the name
        const under = uy > 0.3 && Math.abs(ux) < 0.9;
        if (under) { ux = (dx || (i % 2 ? 1 : -1)) < 0 ? -0.955 : 0.955; uy = 0.297; }
        b.t += dt;
        let wrap = 0; // how much bubble there is round them
        if (b.phase !== "home") idle = false;
        if (b.phase === "wait") { b.s = 0; b.x = X; b.y = Y; if ((b.delay -= dt) <= 0) { b.phase = "out"; b.t = 0; c.vs -= 1.6; } }
        else if (b.phase === "in") {
          // pops, to make room for someone else
          if ((b.delay -= dt) > 0) { /* not yet */ } else { b.s += (0 - b.s) * Math.min(1, dt * 16); if (b.s < 0.04) { burst(b.x, b.y, p.r * 0.6, i); swap.current(i); Object.assign(b, fresh(i, 0.25)); } }
        } else if (b.phase === "out") {
          const A = o.swell, B = o.drift, out = rad * 0.72 + br * 0.9;
          const u = soft(b.t / A), v = clamp((b.t - A) / B, 0, 1), e = 1 - (1 - v) ** 3;
          const at = u * out * (0.55 + 0.45 * u), sway = Math.sin(b.t * 5 + b.seed) * 12 * Math.sin(Math.PI * v);
          const x0 = X + c.x * (1 - v) + ux * at, y0 = Y + c.y * (1 - v) + uy * at;
          // straight there, or bowed out round the name
          const x1 = under ? X + ux * (out + 128 + Math.abs(dx) * 0.2) : (x0 + p.x) / 2, y1 = under ? Y + rad + 78 : (y0 + p.y) / 2;
          const f0 = (1 - e) * (1 - e), f1 = 2 * e * (1 - e), f2 = e * e;
          b.x = x0 * f0 + x1 * f1 + p.x * f2 - uy * sway; b.y = y0 * f0 + y1 * f1 + p.y * f2 + ux * sway;
          if (b.t - dt < A && b.t >= A) { c.vx -= ux * 150; c.vy -= uy * 150; c.vs += 2.4; c.vt += (i % 2 ? 1 : -1) * 0.6; }
          // solid liquid, hiding who's inside till it bursts
          b.s = 0; b.film = 0;
          const wob = 1 + 0.08 * Math.sin(b.t * 14 + b.seed) * (1 - v);
          balls.push([b.x, b.y, br * 1.05 * soft(b.t / (A * 0.8)) * wob, b.film]);
          if (v >= 1) {
            burst(b.x, b.y, br, i, true);
            // revealed: the face swells out of the splash with a bounce
            Object.assign(b, { phase: "home", t: 0, vx: (dx / D) * 200 * o.bounce, vy: (dy / D) * 200 * o.bounce, s: 0.35, vs: 14 * o.bounce });
            pops++; setLanded((q) => q + 1);
          }
        } else if (b.phase === "held" && drag.current) {
          const d = drag.current, k = Math.min(1, dt * 26);
          b.vx = (d.x - b.x) / Math.max(dt, 0.008) * 0.2; b.vy = (d.y - b.y) / Math.max(dt, 0.008) * 0.2;
          b.x += (d.x - b.x) * k; b.y += (d.y - b.y) * k;
          b.film = Math.min(1, b.film + dt * 4); b.from = Math.min(1, b.from + dt * 5);
          const near = soft(1 - (Math.hypot(b.x - X, b.y - Y) - rad * 0.8) / 90);
          balls.push([b.x, b.y, br * b.from, 1 - near]); // the gold gets onto it as it comes near
          wrap = 1;
          b.vs += (1 - b.s) * 300 * dt - b.vs * 18 * dt; b.s += b.vs * dt;
        } else if (b.phase === "eaten") {
          const k = Math.min(1, dt * 9); b.x += (X - b.x) * k; b.y += (Y - b.y) * k; b.s = Math.max(0, b.s - dt * 2.6);
          balls.push([b.x, b.y, br * (0.4 + b.s * 0.6), 0]);
          if (b.s <= 0) { c.vs += 5; c.vt += 2; swap.current(i); Object.assign(b, fresh(i, 1)); }
        } else {
          let tx = p.x, ty = p.y;
          if (!calm) { tx += Math.sin(time * 0.9 + b.seed) * o.bob; ty += Math.cos(time * 1.1 + b.seed * 1.3) * o.bob; }
          const mx = b.x - mouse.current.x, my = b.y - mouse.current.y, m = Math.hypot(mx, my);
          if (!calm && m > p.r + 4 && m < 130) { const f = ((130 - m) / 130) ** 2 * o.shy; tx += (mx / m) * f; ty += (my / m) * f; }
          b.vx += ((tx - b.x) * 95 - b.vx * 9.5) * dt; b.vy += ((ty - b.y) * 95 - b.vy * 9.5) * dt; b.x += b.vx * dt; b.y += b.vy * dt;
          b.vs += ((m < p.r ? 1.12 : 1) - b.s) * 340 * dt - b.vs * 15 * dt; b.s += b.vs * dt;
          if (b.from > 0) {
            // let go of: the bubble lasts till it's nearly back
            const far = Math.hypot(b.x - p.x, b.y - p.y);
            if (far < 24) { burst(b.x, b.y, br, i); b.from = 0; b.vs += 4; } else { balls.push([b.x, b.y, br * b.from, 1]); wrap = 1; }
          }
        }
        node.style.transform = `translate3d(${(b.x - p.r).toFixed(2)}px,${(b.y - p.r).toFixed(2)}px,0) scale(${Math.max(0, b.s).toFixed(4)})`;
        node.style.visibility = b.s < 0.03 ? "hidden" : "visible";
        node.style.setProperty("--wrap", wrap.toFixed(2));
      });
      drops.current = drops.current.filter((d) => {
        // thick liquid lasts longer and falls heavier than soap
        const life = d.film === 0 ? 0.85 : 0.6;
        d.age += dt; d.vy += (d.film === 0 ? 620 : 420) * dt; d.vx *= 1 - 2.2 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
        const r = d.r * (1 - (d.age / life) ** 1.5); if (r > 0.3 && balls.length < MOST) balls.push([d.x, d.y, r, d.film === 0 ? 0 : 0.25]);
        return d.age < life;
      });
      // a new one, every so often
      if (idle && !calm && o.more > 0 && !drag.current) { lull += dt; if (lull > o.more) { lull = 0; relay.current(pops++ % bodies.current.length, 0); } } else lull = 0;
      const { color: hue } = live.current, beat = calm ? 0 : Math.sin(time * 2.2) * 0.016;
      goo?.draw(w, h, calm ? 0 : time, { x: X + c.x, y: Y + c.y, r: rad, turn: c.turn * 0.35 + (calm ? 0 : Math.sin(time * 0.8) * 0.04), sx: Math.max(0.02, 1 + c.s * 0.9 + beat), sy: Math.max(0.02, 1 + c.s * 0.9 - beat) }, balls, o.goo, { ...COLORS[hue], night });
    };
    const tick = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      step(dt);
      id = requestAnimationFrame(tick);
    };
    const run = () => { cancelAnimationFrame(id); if (seen && !document.hidden) { last = performance.now(); id = requestAnimationFrame(tick); } };
    run();
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); });
    io.observe(el);
    const mo = new MutationObserver(() => { night = document.documentElement.classList.contains("dark"); });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(id); io.disconnect(); mo.disconnect(); document.removeEventListener("visibilitychange", run); goo?.destroy(); };
  }, [ready, count, reduce]);

  /* ── playing with it ── */
  const spot = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const poke = () => {
    cue("toggle");
    const c = heart.current;
    c.vs = reduce ? 0 : -7; c.vt += reduce ? 0 : 5;
    // a wave through everyone, and four new ones
    const home = bodies.current.map((b, i) => [b, i] as const).filter(([b]) => b.phase === "home");
    if (reduce) { home.slice(0, 4).forEach(([, i]) => swap.current(i)); return; }
    home.forEach(([b]) => { const dx = b.x - cx, dy = b.y - cy, d = Math.hypot(dx, dy) || 1, f = 24000 / (d + 60); b.vx += (dx / d) * f; b.vy += (dy / d) * f; });
    const first = Math.floor(Math.random() * Math.max(1, home.length));
    for (let k = 0; k < Math.min(4, home.length); k++) relay.current(home[(first + k * Math.max(1, Math.floor(home.length / 4))) % home.length][1], k * 0.09);
  };
  const down = (e: ReactPointerEvent, i: number) => {
    const b = bodies.current[i];
    if (e.button !== 0 || b?.phase !== "home" || reduce) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = spot(e);
    drag.current = { i, x: b.x, y: b.y, px: p.x, py: p.y, dx: b.x - p.x, dy: b.y - p.y, moved: false };
  };
  const move = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = spot(e);
    if (!d.moved && Math.hypot(p.x - d.px, p.y - d.py) > 5) { d.moved = true; bodies.current[d.i].phase = "held"; }
    d.x = p.x + d.dx; d.y = p.y + d.dy;
  };
  const eat = useRef(false); // whether the press that's ending was really a drag
  const up = () => {
    const d = drag.current;
    drag.current = null;
    eat.current = !!d?.moved;
    if (!d?.moved) return;
    const b = bodies.current[d.i];
    b.phase = Math.hypot(b.x - cx, b.y - cy) < R + 26 ? "eaten" : "home";
  };

  const [owner, name] = repo.includes("/") ? repo.split("/") : ["", repo];
  const shown = Math.max(0, stars - count + Math.min(count, landed)) + Math.max(0, landed - count);
  return (
    <section ref={measure} aria-label={`People who starred ${repo}`} onPointerMove={(e) => { mouse.current = spot(e); }} onPointerLeave={() => { mouse.current = { x: -999, y: -999 }; }} className={cn("relative h-full min-h-[420px] w-full overflow-hidden font-[family-name:var(--font-geist-rounded)] select-none", className)} style={{ "--sg-ring": COLORS[color].css } as CSSProperties}>
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
      {ready ? (
        <>
          <Button
            aria-label="More stargazers"
            onClick={poke}
            className={cn("absolute cursor-pointer rounded-full", FOCUS)}
            style={{ left: cx - R, top: cy - R, width: R * 2, height: R * 2 }}
          />
          <div className="pointer-events-none absolute inset-x-0 z-20 text-center" style={{ top: cy + R * 0.98 + 8 }}>
            <p className="text-[22px] leading-7 font-semibold tracking-[-0.015em] text-[var(--lib-ink)] max-sm:text-[19px]">
              {onRepoChange ? <RepoField repo={repo} onChange={onRepoChange} /> : href ? <a href={href} target="_blank" rel="noreferrer" className={cn("pointer-events-auto inline-flex items-center gap-2 rounded-lg hover:underline hover:underline-offset-4", FOCUS)}><Name owner={owner} name={name} /></a> : <span className="inline-flex items-center gap-2"><Name owner={owner} name={name} /></span>}
            </p>
            <p className="mt-0.5 flex items-center justify-center gap-1.5 text-[15px] leading-6 text-[var(--lib-muted)] tabular-nums"><PiStarFill className="size-3.5" style={{ color: COLORS[color].css }} aria-hidden /><Scritto value={`${shown.toLocaleString("en-US")} stars`} transition={{ duration: reduce ? 0 : 260 }} /></p>
          </div>
          <ul>
            {places.map((p, i) => {
              const g = people[who[i] % people.length];
              const inside = (
                <>
                  <span data-ripple className="pointer-events-none absolute inset-0 rounded-[99px] border-2 border-[var(--sg-ring)] opacity-0" aria-hidden />
                  <span data-face className="absolute inset-0 overflow-hidden rounded-full bg-[var(--lib-tray)]">
                    {g.avatar
                      // eslint-disable-next-line @next/next/no-img-element
                      ? <img src={g.avatar} alt="" draggable={false} className="size-full object-cover" />
                      : <Face name={g.name} />}
                  </span>
                  <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full" style={{ opacity: "var(--wrap)", background: "radial-gradient(circle at 32% 24%, rgba(255,255,255,.75), rgba(255,255,255,0) 34%), radial-gradient(circle at 50% 50%, rgba(255,255,255,0) 55%, rgba(255,255,255,.34))" }} />
                  <span aria-hidden className={cn(TAG, "pointer-events-none absolute top-[calc(100%+6px)] left-1/2 rounded-full bg-[var(--lib-ink)] px-2.5 py-1 text-[13px] leading-4 font-medium whitespace-nowrap text-[var(--lib-field)]")}>{g.name}</span>
                </>
              );
              const props = {
                ref: (el: HTMLElement | null) => { els.current[i] = el; },
                className: cn(PERSON, "block rounded-full hover:z-10 focus-visible:z-10", FOCUS),
                style: { width: p.r * 2, height: p.r * 2, visibility: "hidden" } as CSSProperties,
                draggable: false,
                onPointerDown: (e: ReactPointerEvent) => down(e, i),
                onPointerMove: move,
                onPointerUp: up,
                onPointerCancel: up,
              };
              return <li key={i}>{g.href ? <a {...props} href={g.href} target="_blank" rel="noreferrer" aria-label={g.name} onClick={(e) => { if (eat.current) e.preventDefault(); eat.current = false; }}>{inside}</a> : <Button
                {...props}
                aria-label={g.name}
              >{inside}</Button>}</li>;
            })}
          </ul>
        </>
      ) : null}
    </section>
  );
}

/** The repo's name, editable: click it (or Enter on it), type owner/name, Enter to load it, Escape to leave it. */
function RepoField({ repo, onChange }: { repo: string; onChange: (repo: string) => void }) {
  useBind();
  const [draft, setDraft] = useState<string | null>(null);
  const [owner, name] = repo.includes("/") ? repo.split("/") : ["", repo];
  const commit = () => {
    const v = (draft ?? "").trim().replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, "");
    setDraft(null);
    if (/^[\w.-]+\/[\w.-]+$/.test(v) && v !== repo) { cue("success", { emphasis: "subtle" }); onChange(v); }
  };
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") commit();
    if (e.key === "Escape") setDraft(null);
  };
  if (draft !== null) {
    return (
      <span className="pointer-events-auto inline-flex items-center gap-2">
        <SiGithub className="size-5 shrink-0" aria-hidden />
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          data-ruido="type"
          onKeyDown={key}
          onBlur={commit}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="Repository, as owner/name"
          spellCheck={false}
          size={Math.max(8, draft.length + 1)}
          className="rounded-lg bg-[var(--lib-tray)] px-2 text-center font-semibold text-[var(--lib-ink)] outline-none focus-visible:[outline:2px_solid_var(--focus-ring)]"
        />
      </span>
    );
  }
  return (
    <button type="button" onClick={() => setDraft(repo)} title="Change the repository" className={cn("pointer-events-auto inline-flex cursor-text items-center gap-2 rounded-lg px-1 transition-colors hover:bg-[var(--lib-tray)]", FOCUS)}>
      <Name owner={owner} name={name} />
    </button>
  );
}

function Name({ owner, name }: { owner: string; name: string }) {
  return <><SiGithub className="size-5 shrink-0" aria-hidden /><span>{owner ? <span className="font-normal text-[var(--lib-muted)]">{owner}/</span> : null}{name}</span></>;
}

export default Stargazers;
