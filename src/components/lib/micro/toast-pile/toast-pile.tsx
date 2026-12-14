"use client";

import { AnimatePresence, animate, motion, useMotionValue, usePresence, useTransform, type MotionValue } from "motion/react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { play as cue } from "cuelume";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type PileToast = {
  id: string;
  message: string;
  tone?: "default" | "success" | "error";
  action?: { label: string; onClick: () => void };
};

export type ToastPileProps = {
  /** Newest first. */
  toasts: PileToast[];
  onDismiss: (id: string) => void;
  /** Seconds before one goes on its own. Errors stay twice as long. */
  stay?: number;
  /** How hard a new one lands on the rest. */
  weight?: number;
  /** Where the pile stands. */
  className?: string;
};

let made = 0;
/** The toasts, and ways to add one and take one away. */
export function useToastPile() {
  const [toasts, setToasts] = React.useState<PileToast[]>([]);
  const toast = React.useCallback((next: Omit<PileToast, "id">) => {
    const id = `toast-${++made}`;
    setToasts((all) => [{ ...next, id }, ...all]);
    return id;
  }, []);
  const dismiss = React.useCallback((id: string) => setToasts((all) => all.filter((t) => t.id !== id)), []);
  return { toasts, toast, dismiss };
}

/** How many show in the pile, and once it is spread out. */
const MOST = 3;
const READ = 4;
/** How far each one behind shows over the one in front, and the gap once they are spread out. */
const PEEK = 11;
const GAP = 8;
const DROP = 150;
/** A flick at this speed, or a pull this far, and it's gone. In px. */
const FAST = 420;
const FAR = 110;
const FALL = 2600;
const MOVE = { type: "spring", stiffness: 380, damping: 26 } as const;

const ICON = { default: Info, success: CircleCheck, error: CircleAlert };

/** Same toast, same lean at the same depth: nothing lies quite straight in a pile. */
function lean(id: string, depth: number) {
  if (!depth) return 0;
  let n = depth * 7;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) % 997;
  return (n % 2 ? 1 : -1) * (1.2 + (n % 5) * 0.4);
}

type Throw = { vx: number; vy: number; spin: number };

function Toast({
  toast,
  depth,
  spread,
  lift,
  front,
  dent,
  paused,
  stay,
  reduce,
  onSize,
  onHold,
  onDismiss,
}: {
  toast: PileToast;
  depth: number;
  spread: boolean;
  /** How far up it sits when they are spread out. */
  lift: number;
  /** Height of the one in front. */
  front: number;
  dent: MotionValue<number>;
  paused: boolean;
  stay: number;
  reduce: boolean;
  onSize: (id: string, height: number) => void;
  onHold: (held: boolean) => void;
  onDismiss: (id: string) => void;
}) {
  const [present, remove] = usePresence();
  const ref = React.useRef<HTMLLIElement>(null);
  const bodyRef = React.useRef<HTMLDivElement>(null);
  const hidden = depth >= (spread ? READ : MOST);

  const x = useMotionValue(0);
  const y = useMotionValue(reduce ? 0 : -DROP);
  const turn = useMotionValue(reduce ? 0 : depth % 2 ? 5 : -5);
  const scale = useMotionValue(1);
  const fade = useMotionValue(0);
  // The pile gives under a landing, the ones further down less; the one on top rides on them.
  const top = useTransform(() => y.get() + dent.get() * (1 - Math.min(depth, 3) * 0.22));
  const angle = useTransform(() => turn.get() + dent.get() * 0.06 * Math.sign(lean(toast.id, depth)));

  React.useLayoutEffect(() => {
    const el = bodyRef.current!;
    const read = () => onSize(toast.id, el.offsetHeight);
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, [toast.id, onSize]);

  const hand = React.useRef<{ x: number; y: number; gx: number; gy: number; moved: boolean; trail: { x: number; y: number; t: number }[] } | null>(null);
  const flung = React.useRef<Throw | null>(null);
  const [thrown, setThrown] = React.useState(false);

  const restY = spread ? -lift : -depth * PEEK;
  const restTurn = spread || reduce ? 0 : lean(toast.id, depth);
  const restScale = spread ? 1 : 1 - Math.min(depth, MOST) * 0.045;
  const settle = React.useCallback(() => {
    const how = reduce ? { duration: 0 } : MOVE;
    animate(x, 0, how);
    animate(y, restY, how);
    animate(turn, restTurn, how);
    animate(scale, restScale, how);
    animate(fade, hidden ? 0 : 1, { duration: 0.12 });
  }, [reduce, restY, restTurn, restScale, hidden, x, y, turn, scale, fade]);
  React.useEffect(() => {
    if (present && !hand.current) settle();
  }, [present, settle]);

  // Going: thrown, it keeps the speed and spin it left the hand with; otherwise it slips off and falls.
  React.useEffect(() => {
    if (present) return;
    if (reduce) {
      const out = animate(fade, 0, { duration: 0.12, onComplete: remove });
      return () => out.stop();
    }
    const by = flung.current ?? { vx: 40 * (toast.id.length % 2 ? 1 : -1), vy: -120, spin: 70 * (toast.id.charCodeAt(toast.id.length - 1) % 2 ? 1 : -1) };
    for (const value of [x, y, turn, scale]) value.stop();
    const at = { x: x.get(), y: y.get(), turn: turn.get() };
    const time = flung.current ? 0.9 : 0.5;
    animate(fade, 0, { duration: 0.16, delay: time - 0.16 });
    const flight = animate(0, time, {
      duration: time,
      ease: "linear",
      onUpdate: (t) => {
        x.set(at.x + by.vx * t);
        y.set(at.y + by.vy * t + (FALL / 2) * t * t);
        turn.set(at.turn + by.spin * t);
      },
      onComplete: remove,
    });
    return () => flight.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- leaving happens once
  }, [present]);

  const life = (toast.tone === "error" ? 2 : 1) * stay * 1000;
  React.useEffect(() => {
    if (paused || !present) return;
    const timer = setTimeout(() => onDismiss(toast.id), life);
    return () => clearTimeout(timer);
  }, [paused, present, life, toast.id, onDismiss]);

  const release = (event: React.PointerEvent) => {
    const held = hand.current;
    if (!held) return;
    hand.current = null;
    onHold(false);
    if (!held.moved) return;
    const last = { x: event.clientX, y: event.clientY, t: event.timeStamp };
    // Speed over the last moment only, so stopping before letting go counts as stopping.
    const first = held.trail.find((p) => last.t - p.t < 90) ?? last;
    const dt = Math.max(12, last.t - first.t) / 1000;
    const vx = (last.x - first.x) / dt;
    const vy = (last.y - first.y) / dt;
    const speed = event.type === "pointercancel" ? 0 : Math.hypot(vx, vy);
    if (event.type !== "pointercancel" && (speed > FAST || Math.hypot(x.get(), y.get() - restY) > FAR)) {
      const push = Math.min(1, 2600 / Math.max(1, speed));
      // Held off centre, it turns about its middle as it goes.
      const torque = (held.gx * vy - held.gy * vx) * 0.011;
      const way = Math.sign(torque) || Math.sign(vx) || 1;
      flung.current = {
        vx: vx * push,
        vy: vy * push,
        spin: way * Math.max(160, Math.min(820, Math.abs(torque))),
      };
      setThrown(true);
      cue("navigate", { direction: vx < 0 ? "back" : "forward" });
      onDismiss(toast.id);
    } else settle();
  };

  const Icon = ICON[toast.tone ?? "default"];
  return (
    <motion.li
      ref={ref}
      inert={!present || hidden}
      data-toast={toast.id}
      className="pointer-events-auto absolute inset-x-0 bottom-0 cursor-grab touch-none select-none active:cursor-grabbing"
      style={{ x, y: top, rotate: angle, scale, opacity: fade, zIndex: thrown ? 200 : present ? 100 - depth : 50, transformOrigin: spread ? "50% 50%" : "50% 0%" }}
      onPointerDown={(event) => {
        if (event.button !== 0 || reduce || (event.target as Element).closest("button")) return;
        const box = event.currentTarget.getBoundingClientRect();
        hand.current = {
          x: event.clientX - x.get(),
          y: event.clientY - y.get(),
          gx: event.clientX - box.left - box.width / 2,
          gy: event.clientY - box.top - box.height / 2,
          moved: false,
          trail: [],
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        onHold(true);
        for (const value of [x, y, turn, scale]) value.stop();
      }}
      onPointerMove={(event) => {
        const held = hand.current;
        if (!held) return;
        const nx = event.clientX - held.x;
        const ny = event.clientY - held.y;
        if (!held.moved && Math.hypot(nx, ny - restY) < 3) return;
        held.moved = true;
        held.trail = [...held.trail.slice(-12), { x: event.clientX, y: event.clientY, t: event.timeStamp }];
        x.set(nx);
        y.set(ny);
        // It trails from the point it is held by.
        turn.set(restTurn + Math.max(-16, Math.min(16, -(held.gy / 26) * nx * 0.05 + (held.gx / 160) * (ny - restY) * 0.07)));
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <div
        className="relative overflow-hidden rounded-2xl shadow-(--micro-float) transition-[background-color] duration-150"
        // In the pile they are all cut to the size of the one in front.
        style={{
          height: spread || !depth || !front ? undefined : front,
          backgroundColor: `color-mix(in oklab, var(--lib-field), var(--pile-back) ${spread ? 0 : Math.min(depth, 2) * 50}%)`,
        }}
      >
        <div
          ref={bodyRef}
          role={toast.tone === "error" ? "alert" : "status"}
          className={cn("flex min-h-13 items-center gap-2.5 py-2 pr-2 pl-4 transition-opacity duration-150", depth > 0 && !spread && "opacity-0")}
        >
          <Icon
            aria-hidden
            className={cn(
              "size-[18px] shrink-0",
              toast.tone === "error" ? "text-(--critical-text)" : toast.tone === "success" ? "text-(--success-text)" : "text-(--lib-muted)",
            )}
          />
          <span className="min-w-0 flex-1 py-1 text-[14px] leading-5 font-medium text-pretty wrap-anywhere text-(--lib-ink)">{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                cue("success");
                toast.action!.onClick();
                onDismiss(toast.id);
              }}
              className="h-8 shrink-0 cursor-pointer rounded-[10px] bg-[color-mix(in_oklab,var(--lib-ink)_8%,transparent)] micro-pick px-3 text-[13px] font-medium text-(--lib-ink) outline-2 outline-transparent transition-[background-color,scale] duration-150 hover:bg-[color-mix(in_oklab,var(--lib-ink)_13%,transparent)] hover:micro-hover focus-visible:outline-focus-ring active:scale-96"
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={() => {
              cue("close", { emphasis: "subtle" });
              onDismiss(toast.id);
            }}
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-[10px] text-(--lib-muted) outline-2 -outline-offset-2 outline-transparent transition-[color,scale] duration-150 hover:text-(--lib-ink) focus-visible:outline-focus-ring active:scale-90"
          >
            <X aria-hidden className="size-4" strokeWidth={2.25} />
          </button>
        </div>
      </div>
    </motion.li>
  );
}

/**
 * Toasts that pile up. A new one drops on the others, which give under it and are knocked a little
 * askew. Point at the pile and it spreads out to be read. Pick one up and flick it: it leaves with the
 * speed and the spin your hand gave it. Left alone, they slip off one at a time.
 */
export function ToastPile({ toasts, onDismiss, stay = 5, weight = 1, className }: ToastPileProps) {
  const reduce = useReduceMotion();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const [near, setNear] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const [held, setHeld] = React.useState(false);
  const [away, setAway] = React.useState(false);
  const [sizes, setSizes] = React.useState<Record<string, number>>({});
  const spread = toasts.length > 1 && (near || focused);

  const onSize = React.useCallback((id: string, height: number) => {
    setSizes((now) => (now[id] === height ? now : { ...now, [id]: height }));
  }, []);

  const dent = useMotionValue(0);
  const newest = toasts[0]?.id;
  const count = toasts.length;
  const was = React.useRef({ newest, count });
  React.useEffect(() => {
    const before = was.current;
    was.current = { newest, count };
    if (newest === before.newest || count <= before.count) return;
    cue("tap", { emphasis: "subtle" });
    if (reduce) return;
    // When the new one gets there, not when it sets off.
    const timer = setTimeout(() => {
      animate(dent, 0, { type: "spring", stiffness: 420, damping: 13, velocity: 420 * weight });
    }, 90);
    return () => clearTimeout(timer);
  }, [newest, count, reduce, weight, dent]);

  // Nobody is reading them while the page is out of sight.
  React.useEffect(() => {
    const read = () => setAway(document.hidden);
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, []);

  const dismiss = React.useCallback(
    (id: string) => {
      const root = rootRef.current;
      const one = root?.querySelector(`[data-toast="${id}"]`);
      if (one?.contains(document.activeElement)) {
        // Hand the focus on before it goes, or the keyboard is left nowhere.
        const all = [...root!.querySelectorAll("[data-toast]:not([inert])")];
        const next = all[all.indexOf(one) + 1] ?? all[all.indexOf(one) - 1];
        next?.querySelector<HTMLElement>("button:last-of-type")?.focus();
        if (!next) setFocused(false);
      }
      onDismiss(id);
    },
    [onDismiss],
  );

  const tall = (id: string) => sizes[id] ?? 52;
  // Any more than can be shown wait behind the last.
  const lifts = toasts.map((_, i) => toasts.slice(0, Math.min(i, READ - 1)).reduce((sum, t) => sum + tall(t.id) + GAP, 0));
  const reach = spread ? lifts[lifts.length - 1] + tall(toasts[Math.min(toasts.length, READ) - 1].id) : toasts.length ? tall(toasts[0].id) + PEEK * 2 : 0;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="Notifications"
      className={cn(
        "pointer-events-none fixed inset-x-0 bottom-6 z-50 mx-auto w-[min(360px,calc(100%-32px))] [--pile-back:color-mix(in_oklab,var(--lib-tray),var(--lib-ink)_9%)] dark:[--pile-back:color-mix(in_oklab,var(--lib-tray),var(--lib-field)_20%)]",
        className,
      )}
      onFocus={(event) => event.target.matches(":focus-visible") && setFocused(true)}
      onBlur={(event) => !event.currentTarget.contains(event.relatedTarget) && setFocused(false)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        const id = (event.target as Element).closest<HTMLElement>("[data-toast]")?.dataset.toast;
        if (!id) return;
        // This Escape was for the toast, not for anything the page is inside of.
        event.preventDefault();
        event.stopPropagation();
        dismiss(id);
      }}
      onPointerEnter={(event) => event.pointerType !== "touch" && setNear(true)}
      onPointerLeave={() => setNear(false)}
    >
      {/* Keeps the pointer on the pile while it crosses from one to the next. */}
      <div aria-hidden className={cn("absolute inset-x-0 -bottom-2", toasts.length > 0 && "pointer-events-auto")} style={{ height: toasts.length ? reach + 16 : 0 }} />
      <ol className="m-0 list-none p-0">
        <AnimatePresence>
          {toasts.map((toast, i) => (
            <Toast
              key={toast.id}
              toast={toast}
              depth={i}
              spread={spread}
              lift={lifts[i]}
              front={tall(toasts[0].id)}
              dent={dent}
              paused={near || focused || held || away}
              stay={stay}
              reduce={reduce}
              onSize={onSize}
              onHold={setHeld}
              onDismiss={dismiss}
            />
          ))}
        </AnimatePresence>
      </ol>
    </div>
  );
}
