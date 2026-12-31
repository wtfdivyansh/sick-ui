"use client";

import { Plus } from "lucide-react";
import { animate, AnimatePresence, motion, useMotionValue, usePresence } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type CradlePerson = {
  id: string;
  name: string;
  src?: string;
  /** The disc's colour when there is no picture. */
  color?: string;
};

export type CradleAvatarsProps = {
  /** Newest first. Put someone at the front and they are knocked in. */
  people: CradlePerson[];
  /** How many are shown before the rest are counted. */
  max?: number;
  onInvite?: () => void;
  onRemove?: (id: string) => void;
  className?: string;
};

const SIZE = 44;
const PITCH = SIZE + 3;
/** Seconds until the newcomer is down, until they touch the row on the way, and for the knock to pass through one person. */
const LAND = 0.28;
const TOUCH = 0.175;
const PASS = 0.014;
/**
 * However fast people are added, they go in one at a time, this far apart. It has to be longer than
 * LAND - TOUCH, so nobody is knocked along before they are down.
 */
const BEAT = 0.12;
/** Further behind than this and the row skips to the latest. */
const BACKLOG = 8;
/** How long the last one spends in the air on the way into the count. */
const HOP = 0.34;
const KNOCK = { type: "spring", stiffness: 640, damping: 23 } as const;

/** Where slot `n` is. The invite button has the place before the first. */
const place = (n: number) => (n + 1) * PITCH;
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((word) => word[0])
    .slice(0, 2)
    .join("");

/** What just happened to the row, so each person knows which way they were knocked and from where. */
type Change = { kind: "in" | "out" | "none"; at: number };

function Person({
  person,
  slot,
  max,
  change,
  onRemove,
}: {
  person: CradlePerson;
  slot: number;
  max: number;
  change: Change;
  onRemove?: (event: React.MouseEvent<HTMLButtonElement>) => void;
}) {
  const reduce = useReduceMotion();
  const [present, leave] = usePresence();
  const hidden = slot >= max;
  const [arriving] = React.useState(change.kind === "in" && slot === 0);
  const x = useMotionValue(place(arriving && !reduce ? -1 : Math.min(slot, max)));
  const y = useMotionValue(0);
  const turn = useMotionValue(0);
  const scale = useMotionValue(hidden ? 0.5 : arriving ? 0.4 : 1);
  const opacity = useMotionValue(hidden || arriving ? 0 : 1);
  const was = React.useRef(slot);
  const changeRef = React.useRef(change);

  React.useEffect(() => {
    changeRef.current = change;
  });

  React.useEffect(() => {
    if (present) return;
    if (hidden) {
      leave?.();
      return;
    }
    const runs = reduce
      ? [animate(opacity, 0, { duration: 0.12 })]
      : [
          animate(y, -30, { duration: 0.2, ease: "easeOut" }),
          animate(scale, 0.5, { duration: 0.2, ease: "easeIn" }),
          animate(opacity, 0, { duration: 0.12, delay: 0.08 }),
        ];
    let live = true;
    Promise.all(runs).then(() => live && leave?.());
    return () => {
      live = false;
      runs.forEach((run) => run.stop());
    };
  }, [present, hidden, leave, reduce, opacity, scale, y]);

  React.useEffect(() => {
    if (!arriving) return;
    // Tossed out of the button, over, and down against the first in the row.
    const runs = reduce
      ? [animate(opacity, 1, { duration: 0.15 }), animate(scale, 1, { duration: 0 })]
      : [
          animate(x, place(0), { duration: LAND, ease: [0.3, 0.1, 0.8, 0.9] }),
          animate(y, [0, -SIZE * 0.95, 0], { duration: LAND, times: [0, 0.46, 1], ease: ["easeOut", "easeIn"] }),
          animate(turn, [-50, 14, -7, 0], { duration: LAND + 0.4, times: [0, 0.43, 0.7, 1], ease: "easeOut" }),
          animate(scale, 1, { duration: 0.18, ease: "easeOut" }),
          animate(opacity, 1, { duration: 0.06 }),
        ];
    return () => runs.forEach((run) => run.stop());
    // Only ever on the way in: once in the row, a new place is the next effect's business.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const gone = React.useRef(false);
  React.useEffect(() => {
    gone.current = !present;
  }, [present]);
  // Knocks are numbered, so one that was sent later but got here sooner isn't undone.
  const knocks = React.useRef({ sent: 0, felt: 0 });

  React.useEffect(() => {
    const from = was.current;
    was.current = slot;
    // Already in the count, and only further back in it.
    if (from === slot || (from >= max && slot >= max)) return;
    if (reduce) {
      x.jump(place(Math.min(slot, max)));
      scale.jump(1);
      animate(opacity, slot >= max ? 0 : 1, { duration: 0.15 });
      return;
    }

    const { kind, at } = changeRef.current;
    const way = Math.sign(slot - from);
    const delay = kind === "in" ? TOUCH + from * PASS : from >= max ? 0.1 : 0.09 + Math.max(0, slot - at) * 0.03;
    // Nothing is touched until the knock gets here, so a hop or a landing under way is finished first.
    const knock = ++knocks.current.sent;
    window.setTimeout(() => {
      if (gone.current || knock < knocks.current.felt) return;
      knocks.current.felt = knock;
      if (slot >= max) {
        // Last in the row: nobody to pass the knock to, so this one flies, and drops into the count.
        animate(x, place(max), { duration: HOP, ease: "linear" });
        animate(y, [null, -SIZE * 0.82, 0], { duration: HOP, times: [0, 0.45, 1], ease: ["easeOut", "easeIn"] });
        animate(turn, 70, { duration: HOP, ease: "linear" });
        animate(scale, 0.55, { delay: HOP * 0.5, duration: HOP * 0.5, ease: "easeIn" });
        animate(opacity, 0, { delay: HOP * 0.86, duration: HOP * 0.14 });
      } else if (from >= max) {
        // Let back out of the count, from wherever it had got to on the way in.
        animate(x, place(slot), { duration: HOP, ease: "easeOut" });
        animate(y, [null, -SIZE * 0.7, 0], { duration: HOP, times: [0, 0.5, 1], ease: ["easeOut", "easeIn"] });
        animate(turn, [null, -8, 0], { duration: HOP + 0.25, times: [0, 0.6, 1], ease: "easeOut" });
        animate(scale, 1, { duration: 0.2, ease: "easeOut" });
        animate(opacity, 1, { duration: 0.06 });
      } else {
        animate(x, place(slot), KNOCK);
        animate(turn, [null, way * 13, way * -6, 0], { duration: 0.5, times: [0, 0.2, 0.55, 1], ease: "easeOut" });
        animate(y, 0, { duration: 0.12 });
        animate(scale, 1, { duration: 0.12 });
        animate(opacity, 1, { duration: 0.1 });
      }
    }, delay * 1000);
  }, [slot, max, reduce, x, y, turn, scale, opacity]);

  const face = (
    <span
      className="grid size-full place-items-center overflow-hidden rounded-full text-[14px] font-semibold text-black/75"
      style={{ background: person.color ?? "oklch(82% 0.02 260)" }}
    >
      {person.src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={person.src} alt="" className="size-full object-cover" draggable={false} />
      ) : (
        initials(person.name)
      )}
    </span>
  );

  return (
    <motion.li
      aria-hidden={hidden || !present || undefined}
      inert={hidden || !present}
      className={cn("group/person absolute top-0 left-0", arriving && slot === 0 && "z-1")}
      style={{ width: SIZE, height: SIZE, x, y, opacity }}
    >
      <motion.span className="block size-full" style={{ rotate: turn, scale }}>
        {onRemove ? (
          <button
            type="button"
            aria-label={`Remove ${person.name}`}
            onClick={onRemove}
            className="block size-full cursor-pointer rounded-full outline-2 outline-offset-2 outline-transparent transition-transform duration-150 ease-out focus-visible:outline-focus-ring active:scale-92"
          >
            {face}
          </button>
        ) : (
          <span role="img" aria-label={person.name} className="block size-full">
            {face}
          </span>
        )}
      </motion.span>
      <span
        aria-hidden
        className="pointer-events-none absolute top-full left-1/2 mt-2 -translate-x-1/2 text-[13px] whitespace-nowrap text-(--lib-muted) opacity-0 transition-opacity duration-150 group-hover/person:opacity-100 group-has-focus-visible/person:opacity-100"
      >
        {person.name}
      </span>
    </motion.li>
  );
}

/** The count, which is only told about someone once they have landed in it. */
function Count({ value, slot }: { value: number; slot: number }) {
  const reduce = useReduceMotion();
  const squash = useMotionValue(1);
  const was = React.useRef(value);
  React.useEffect(() => {
    const more = value > was.current;
    const same = value === was.current;
    was.current = value;
    if (same || reduce) return;
    const run = animate(squash, more ? [1, 0.84, 1.08, 1] : [1, 1.1, 0.97, 1], { duration: 0.4, times: [0, 0.22, 0.6, 1] });
    return () => run.stop();
  }, [value, reduce, squash]);

  return (
    <motion.span
      aria-hidden
      className="absolute top-0 z-3"
      style={{ left: place(slot), width: SIZE, height: SIZE }}
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      exit={{ scale: 0.5, opacity: 0 }}
      transition={reduce ? { duration: 0.1 } : { type: "spring", duration: 0.35, bounce: 0.35 }}
    >
      <motion.span
        className="relative grid size-full place-items-center overflow-hidden rounded-full micro-raised [--raised:11%] text-[14px] font-medium text-(--lib-ink) tabular-nums"
        style={{ scale: squash }}
      >
        +{value}
      </motion.span>
    </motion.span>
  );
}

const same = (a: CradlePerson[], b: CradlePerson[]) => a.length === b.length && a.every((p, i) => p.id === b[i].id);

/** The row as it should look now: every change that was asked for, but never two on the same beat. */
function useOneByOne(asked: CradlePerson[], reduce: boolean) {
  const [shown, setShown] = React.useState(asked);
  const line = React.useRef<CradlePerson[][]>([]);
  const last = React.useRef(asked);
  const free = React.useRef(0);
  const timer = React.useRef(0);

  React.useEffect(() => {
    if (last.current === asked) return;
    const moved = !same(last.current, asked);
    last.current = asked;
    if (reduce) {
      line.current = [];
      return;
    }
    if (!moved && line.current.length) line.current[line.current.length - 1] = asked;
    else line.current.push(asked);
    if (line.current.length > BACKLOG) line.current = [asked];

    const step = () => {
      const next = line.current.shift();
      timer.current = 0;
      if (!next) return;
      free.current = performance.now() + BEAT * 1000;
      setShown(next);
      if (line.current.length) timer.current = window.setTimeout(step, BEAT * 1000);
    };
    if (!timer.current) timer.current = window.setTimeout(step, Math.max(0, free.current - performance.now()));
  }, [asked, reduce]);

  React.useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      timer.current = 0;
    },
    [],
  );
  return reduce ? asked : shown;
}

/**
 * An avatar group that works like a Newton's cradle. Invite someone and they are tossed against the
 * front of the row; the knock runs through everyone, and the last one flies off into the count.
 * Remove someone and the row closes up, with the count giving one back.
 */
export function CradleAvatars({ people: asked, max = 4, onInvite, onRemove, className }: CradleAvatarsProps) {
  const reduce = useReduceMotion();
  const listRef = React.useRef<HTMLUListElement>(null);
  const people = useOneByOne(asked, reduce);

  // What changed since the last render, worked out from who is there.
  const [seen, setSeen] = React.useState<{ people: CradlePerson[]; change: Change }>({
    people,
    change: { kind: "none", at: 0 },
  });
  let change = seen.change;
  if (seen.people !== people) {
    const before = new Set(seen.people.map((p) => p.id));
    const after = new Set(people.map((p) => p.id));
    change =
      people[0] && !before.has(people[0].id)
        ? { kind: "in", at: 0 }
        : { kind: "out", at: Math.max(0, seen.people.findIndex((p) => !after.has(p.id))) };
    setSeen({ people, change });
  }

  const extra = Math.max(0, people.length - max);
  // Everyone is counted as they land, however many are in the air: up then, down as they leave.
  const [counted, setCounted] = React.useState(extra);
  const told = React.useRef(extra);
  React.useEffect(() => {
    const more = extra - told.current;
    if (!more) return;
    told.current = extra;
    const wait = reduce ? 0 : more > 0 ? TOUCH + (max - 1) * PASS + HOP * 0.9 : 0.1;
    window.setTimeout(() => setCounted((n) => n + more), wait * 1000);
  }, [extra, max, reduce]);

  return (
    <div className={cn("relative", className)} style={{ width: place(max) + SIZE, height: SIZE }}>
      <ul ref={listRef} aria-label="People" className="absolute inset-0 m-0 list-none p-0">
        <AnimatePresence initial={false}>
          {people.slice(0, max + BACKLOG).map((person, slot) => (
            <Person
              key={person.id}
              person={person}
              slot={slot}
              max={max}
              change={change}
              onRemove={
                onRemove &&
                ((event) => {
                  cue("close");
                  // From the keyboard, the next person along takes the focus.
                  if (event.detail === 0) {
                    const all = [...listRef.current!.querySelectorAll<HTMLElement>("li:not([inert]) button")];
                    const at = all.indexOf(event.currentTarget);
                    (all[at + 1] ?? all[at - 1])?.focus();
                  }
                  onRemove(person.id);
                })
              }
            />
          ))}
        </AnimatePresence>
      </ul>
      <AnimatePresence initial={false}>{counted > 0 && <Count key="count" value={counted} slot={max} />}</AnimatePresence>
      <span role="status" className="sr-only">
        {asked.length} people
      </span>
      {onInvite && (
        <motion.button
          type="button"
          aria-label="Invite"
          onClick={() => {
            cue("tap");
            onInvite();
          }}
          whileTap={reduce ? undefined : { scale: 0.86 }}
          transition={{ type: "spring", stiffness: 700, damping: 16 }}
          className="absolute top-0 left-0 z-3 grid cursor-pointer touch-manipulation place-items-center rounded-full bg-(--lib-ink) text-(--ground) outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring"
          style={{ width: SIZE, height: SIZE }}
        >
          <Plus className="size-[18px]" strokeWidth={2.5} aria-hidden />
        </motion.button>
      )}
    </div>
  );
}
