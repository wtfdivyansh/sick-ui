"use client";

import { Checkbox } from "@ui-sdk/react/checkbox";
import { AnimatePresence, animate, motion, useMotionTemplate, useMotionValue, usePresence, useTransform, type MotionValue } from "motion/react";
import { ArrowUp, Trash2, X } from "lucide-react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { Odometer } from "../../shared/odometer";
import { TickBox } from "../../shared/tick-box";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type BulkColumn<Row> = {
  key: string;
  label: string;
  cell: (row: Row) => React.ReactNode;
  /** What it is sorted by. Leave it out and the column can't be sorted. */
  sort?: (row: Row) => string | number;
  /** Width in px. The column without one takes what is left. */
  width?: number;
  align?: "start" | "end";
  /** Left out when the table is narrow. */
  wide?: boolean;
};

export type BulkAction = { label: string; icon: React.ReactNode; onAction: (ids: string[]) => void };

export type BulkTableProps<Row extends { id: string }> = {
  /** Said of the table, for screen readers. */
  label: string;
  columns: BulkColumn<Row>[];
  rows: Row[];
  onRowsChange: (rows: Row[]) => void;
  /** Names a row, for its checkbox. */
  name: (row: Row) => string;
  /** One of them, and more than one. */
  noun?: [string, string];
  /** What else can be done to the ticked rows. Deleting is built in. */
  actions?: BulkAction[];
  /** How far the selection stretches after the pointer, in px. */
  stretch?: number;
  /** Seconds a gap takes to close. */
  pace?: number;
  className?: string;
};

const ROW = 42;
const CORNER = 10;
/** As much of the row as the checkbox takes up: where a selection starts from. */
const HEAD = 42;
/** Seconds the sheet takes over each row when it is rolled out over many. */
const ROLL = 0.04;
const BOUNCE = { type: "spring", visualDuration: 0.32, bounce: 0.34 } as const;
const TWANG = { type: "spring", stiffness: 420, damping: 15 } as const;

type Body = { pull: MotionValue<number>; jolt: MotionValue<number> };
type Book = Map<string, Body>;

const cellClass = (column: { align?: "start" | "end"; width?: number; wide?: boolean }) =>
  cn(
    "min-w-0 items-center px-2",
    column.wide ? "hidden @md:flex" : "flex",
    column.width ? "shrink-0" : "flex-1",
    column.align === "end" && "justify-end text-right tabular-nums",
  );

/** The selection behind a row. It grows out of whatever it touches: the ticked row over or under it, or its own checkbox. */
function Pan({ on, above, below, roll, delay, pull, doomed, reduce }: { on: boolean; above: boolean; below: boolean; roll: number; delay: number; pull: MotionValue<number>; doomed: boolean; reduce: boolean }) {
  const top = useMotionValue(0);
  const bottom = useMotionValue(0);
  const side = useMotionValue(on ? 0 : 1);
  const shown = useMotionValue(on ? 1 : 0);
  const high = useMotionValue(CORNER);
  const low = useMotionValue(CORNER);
  // These come before the effect below, so they are already listening when it sets things.
  // Negative goes past the row: the edge bulging after the pointer, or springing a little too far.
  const t = useTransform(() => top.get() + Math.min(0, pull.get()));
  const b = useTransform(() => bottom.get() - Math.max(0, pull.get()));
  const right = useMotionTemplate`max(-5px, calc((100% - ${HEAD}px) * ${side}))`;
  const radius = useMotionTemplate`${high}px ${high}px ${low}px ${low}px`;
  const was = React.useRef(on);

  React.useLayoutEffect(() => {
    const turned = was.current !== on;
    was.current = on;
    const corners = () => {
      animate(high, above ? 0 : CORNER, { duration: 0.16 });
      animate(low, below ? 0 : CORNER, { duration: 0.16 });
    };
    if (reduce) {
      for (const value of [top, bottom, side]) value.jump(0);
      shown.jump(on ? 1 : 0);
      high.jump(above ? 0 : CORNER);
      low.jump(below ? 0 : CORNER);
      return;
    }
    if (!turned) {
      if (on) corners();
      return;
    }
    if (on) {
      if (roll) {
        // One of many at once: the edge passes over them in turn, and only the last of them bounces.
        const down = roll > 0;
        top.jump(down ? 0 : ROW);
        bottom.jump(down ? ROW : 0);
        side.jump(0);
        high.jump(above ? 0 : CORNER);
        low.jump(below ? 0 : CORNER);
        animate(shown, 1, { duration: 0.01, delay });
        const last = down ? !below : !above;
        animate(down ? bottom : top, 0, last ? { ...BOUNCE, delay } : { duration: ROLL, ease: "linear", delay });
        return;
      }
      if (shown.get() < 0.5) {
        top.jump(!above && below ? ROW : 0);
        bottom.jump(above ? ROW : 0);
        side.jump(above || below ? 0 : 1);
        high.jump(above ? 0 : CORNER);
        low.jump(below ? 0 : CORNER);
      } else corners();
      animate(shown, 1, { duration: 0.01, delay });
      for (const value of [top, bottom, side]) animate(value, 0, { ...BOUNCE, delay });
      return;
    }
    const away = { duration: 0.2, ease: [0.4, 0, 0.6, 1], delay } as const;
    if (above) animate(bottom, ROW, away);
    else if (below) animate(top, ROW, away);
    else animate(side, 1, away);
    animate(shown, 0, { duration: 0.05, delay: delay + 0.15 });
  }, [on, above, below, roll, delay, reduce, top, bottom, side, shown, high, low]);

  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute left-0 overflow-hidden bg-(--lib-layer) micro-pick"
      style={{ top: t, bottom: b, right, borderRadius: radius, opacity: shown }}
    >
      <span className={cn("absolute inset-0 bg-[color-mix(in_oklab,var(--critical)_12%,white)] dark:bg-[color-mix(in_oklab,var(--critical)_26%,var(--lib-layer))] transition-opacity duration-150", !doomed && "opacity-0")} />
    </motion.span>
  );
}

function Line<Row extends { id: string }>({
  row,
  name,
  columns,
  slot,
  sorted,
  ticked,
  above,
  below,
  roll,
  delay,
  pace,
  book,
  reduce,
  onPress,
  onDrag,
  onDrop,
  onToggle,
}: {
  row: Row;
  name: string;
  columns: BulkColumn<Row>[];
  slot: number;
  /** Counts the sortings, so a row can tell one from a row being taken out. */
  sorted: number;
  ticked: boolean;
  above: boolean;
  below: boolean;
  /** Rolled over along with others: 1 downwards, -1 upwards, 0 on its own. */
  roll: number;
  delay: number;
  pace: number;
  book: React.RefObject<Book>;
  reduce: boolean;
  onPress: (slot: number, range: boolean) => void;
  onDrag: (clientY: number) => void;
  onDrop: () => void;
  onToggle: (slot: number, range: boolean) => void;
}) {
  const [present, remove] = usePresence();
  const ref = React.useRef<HTMLDivElement>(null);
  const height = useMotionValue(ROW);
  const pull = useMotionValue(0);
  const jolt = useMotionValue(0);
  const shift = useMotionValue(0);
  const fade = useMotionValue(1);
  const y = useTransform(() => jolt.get() + shift.get());
  // What is in it is squeezed along with it, not cut off.
  const squash = useTransform(() => Math.max(0, height.get()) / ROW);
  const words = useTransform(() => fade.get() * Math.max(0, Math.min(1, (height.get() / ROW - 0.35) / 0.5)));

  React.useLayoutEffect(() => {
    const all = book.current;
    const body = { pull, jolt };
    all.set(row.id, body);
    return () => {
      if (all.get(row.id) === body) all.delete(row.id);
    };
  }, [book, row.id, pull, jolt]);

  // Squeezed shut on the way out, sprung open on the way in.
  const first = React.useRef(true);
  const here = React.useRef<boolean | null>(null);
  React.useLayoutEffect(() => {
    const before = here.current;
    here.current = present;
    if (before === present) return;
    if (!present) {
      const run = animate(height, 0, {
        duration: reduce ? 0 : pace,
        ease: [0.55, -0.22, 0.85, 0.5],
        onComplete: () => remove(),
      });
      return () => run.stop();
    }
    if (before === null) {
      // There from the start, or put back.
      if (!ref.current?.parentElement?.dataset.ready || reduce) return;
      height.jump(0);
    }
    const run = animate(height, ROW, { type: "spring", visualDuration: pace * 1.1, bounce: 0.36 });
    return () => {
      run.stop();
      // Run again by React with nothing changed: start over rather than stay shut.
      here.current = before;
    };
  }, [present, reduce, pace, height, remove]);

  // Sorted: it slips out the way it is going, and comes in to its new place from that side.
  const place = React.useRef({ slot, sorted });
  React.useLayoutEffect(() => {
    const then = place.current;
    place.current = { slot, sorted };
    if (first.current) {
      first.current = false;
      return;
    }
    if (then.sorted === sorted || then.slot === slot || reduce) return;
    const way = Math.sign(slot - then.slot);
    const old = (then.slot - slot) * ROW;
    // It goes down the table as a ripple, so there is always something there to read.
    const leave = then.slot * 0.018;
    const start = fade.get() < 0.4 ? 0 : Math.max(leave + 0.09, slot * 0.018 + 0.08);
    if (start) {
      shift.jump(old);
      animate(shift, old + way * 9, { duration: 0.09, delay: leave, ease: "easeIn" });
      animate(fade, 0, { duration: 0.09, delay: leave, ease: "easeIn" });
    }
    const wait = window.setTimeout(() => {
      fade.jump(0);
      shift.jump(-way * 20);
      animate(shift, 0, { type: "spring", visualDuration: 0.36, bounce: 0.34 });
      animate(fade, 1, { duration: 0.16 });
    }, start * 1000);
    return () => {
      window.clearTimeout(wait);
      // Put back in place should nothing follow; a new sorting takes it from here.
      shift.jump(0);
      fade.jump(place.current.sorted === sorted ? 1 : 0);
    };
  }, [slot, sorted, reduce, shift, fade]);

  const down = React.useRef(false);
  return (
    <motion.div
      ref={ref}
      role="row"
      inert={!present}
      aria-hidden={!present || undefined}
      data-row={row.id}
      className="relative text-[14px]"
      style={{ height, y }}
    >
      <Pan on={ticked || !present} above={above} below={below} roll={roll} delay={delay} pull={pull} doomed={!present} reduce={reduce} />
      <motion.div className="absolute inset-x-0 top-0 flex origin-top" style={{ height: ROW, scaleY: squash, opacity: words }}>
        <div role="cell" className="flex">
          <Checkbox
            checked={ticked}
            aria-label={`Select ${name}`}
            className="group/tick grid h-full cursor-pointer touch-none place-items-center rounded-[10px] outline-none select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--focus-ring)"
            style={{ width: HEAD }}
            onPointerDown={(event) => {
              if (event.button !== 0) return;
              down.current = true;
              event.currentTarget.setPointerCapture(event.pointerId);
              onPress(slot, event.shiftKey);
            }}
            onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && onDrag(event.clientY)}
            onLostPointerCapture={onDrop}
            onClick={(event) => {
              event.preventDefault();
              // The press has done it already. What is left is keys, and screen readers.
              if (!down.current) onToggle(slot, event.shiftKey);
              down.current = false;
            }}
          >
            <TickBox state={ticked} reduce={reduce} delay={delay} />
          </Checkbox>
        </div>
        {columns.map((column, i) => (
          <div
            key={column.key}
            role="cell"
            className={cn(cellClass(column), i === 0 ? "pl-0.5 font-medium text-(--lib-ink)" : "text-(--lib-muted)", i === columns.length - 1 && "pr-3.5")}
            style={{ width: column.width }}
          >
            <span className="min-w-0 truncate">{column.cell(row)}</span>
          </div>
        ))}
      </motion.div>
    </motion.div>
  );
}

const BUTTON =
  "flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 text-[13px] font-medium outline-none select-none transition-[background-color,color] duration-150 hover:bg-[color-mix(in_oklab,var(--lib-ink)_8%,transparent)] hover:micro-tint focus-visible:outline-2 focus-visible:outline-(--focus-ring) [&_svg]:size-[15px] [&_svg]:shrink-0";

/**
 * A table you can do things to many rows of. The selection is one rubber sheet: tick a row and it
 * grows out of the checkbox, tick the next and it stretches over that too. Press a checkbox and drag
 * to paint it over as many as you like. Delete, and the sheet is squeezed shut and the rows either
 * side knock together; undo springs it open again. Shift and a click ticks everything in between,
 * and Escape lets go of all of it.
 */
export function BulkTable<Row extends { id: string }>({
  label,
  columns,
  rows,
  onRowsChange,
  name,
  noun = ["row", "rows"],
  actions = [],
  stretch = 11,
  pace = 0.36,
  className,
}: BulkTableProps<Row>) {
  const reduce = useReduceMotion();
  const [ticked, setTicked] = React.useState<ReadonlySet<string>>(() => new Set());
  /** Where the last sweep over many rows set out from. */
  const [wave, setWave] = React.useState<number | null>(null);
  const [sort, setSort] = React.useState<{ key: string; down: boolean; no: number } | null>(null);
  const [undo, setUndo] = React.useState<{ row: Row; at: number }[] | null>(null);
  const [said, setSaid] = React.useState("");

  const order = React.useMemo(() => {
    const by = columns.find((column) => column.key === sort?.key)?.sort;
    if (!by || !sort) return rows;
    return [...rows].sort((a, b) => {
      const p = by(a);
      const q = by(b);
      const n = typeof p === "string" ? p.localeCompare(String(q), undefined, { numeric: true }) : p - Number(q);
      return sort.down ? -n : n;
    });
  }, [rows, columns, sort]);
  const picked = order.filter((row) => ticked.has(row.id)).map((row) => row.id);
  const count = picked.length;
  const all = count > 0 && count === order.length;
  const words = (n: number) => `${n} ${n === 1 ? noun[0] : noun[1]}`;

  const book = React.useRef<Book>(new Map());
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    // From here on a new row is one that was put back.
    listRef.current!.dataset.ready = "true";
  }, []);

  const anchor = React.useRef<string | null>(null);
  const toggle = (slot: number, range: boolean) => {
    const next = new Set(ticked);
    const on = !ticked.has(order[slot].id);
    const from = range ? order.findIndex((row) => row.id === anchor.current) : slot;
    const [a, b] = from < 0 ? [slot, slot] : [Math.min(from, slot), Math.max(from, slot)];
    for (let i = a; i <= b; i++) next[on ? "add" : "delete"](order[i].id);
    anchor.current = order[slot].id;
    setWave(range && from >= 0 ? from : null);
    setTicked(next);
    cue("tap", { emphasis: "subtle" });
    return on;
  };

  // Painting: from the row it was started on to the one under the pointer, over what was there before.
  const brush = React.useRef<{ from: number; at: number; on: boolean; base: ReadonlySet<string>; held: string | null } | null>(null);
  const press = (slot: number, range: boolean) => {
    const base = ticked;
    const on = toggle(slot, range);
    brush.current = range ? null : { from: slot, at: slot, on, base, held: null };
  };
  const letGo = (id: string | null) => {
    const body = id && book.current.get(id);
    if (body) animate(body.pull, 0, TWANG);
  };
  const drag = (clientY: number) => {
    const b = brush.current;
    const box = listRef.current?.getBoundingClientRect();
    if (!b || !box) return;
    const y = (clientY - box.top) / ROW;
    const at = Math.max(0, Math.min(order.length - 1, Math.floor(y)));
    if (at !== b.at) {
      b.at = at;
      const next = new Set(b.base);
      for (let i = Math.min(b.from, at); i <= Math.max(b.from, at); i++) next[b.on ? "add" : "delete"](order[i].id);
      setWave(null);
      setTicked(next);
      cue("tap", { emphasis: "subtle" });
    }
    if (!b.on || reduce) return;
    // The edge nearest the pointer leans after it.
    const id = order[at].id;
    if (b.held && b.held !== id) letGo(b.held);
    b.held = id;
    const off = y - at - 0.5;
    const reach = Math.sign(off) * stretch * (1 - Math.exp(-Math.max(0, Math.abs(off) - 0.12) * 2.2));
    book.current.get(id)?.pull.set(reach);
  };
  const drop = () => {
    if (brush.current) letGo(brush.current.held);
    if (brush.current) anchor.current = order[brush.current.at]?.id ?? null;
    brush.current = null;
  };
  const clear = () => {
    setWave(null);
    setTicked(new Set());
  };

  const barRef = React.useRef<HTMLDivElement>(null);
  const undoRef = React.useRef<HTMLButtonElement>(null);
  const allRef = React.useRef<HTMLButtonElement>(null);
  const move = React.useRef<"undo" | "all" | null>(null);
  const knock = React.useRef(0);
  const destroy = () => {
    const gone = rows.flatMap((row, at) => (ticked.has(row.id) ? [{ row, at }] : []));
    if (!gone.length) return;
    cue("close", { emphasis: "subtle" });
    move.current = barRef.current?.contains(document.activeElement) ? "undo" : null;
    if (!reduce) {
      // How far each of the rest is from the nearest place something went, and on which side.
      const kicks: [string, number][] = [];
      order.forEach((row, i) => {
        if (ticked.has(row.id)) return;
        let up = 1;
        while (i - up >= 0 && !ticked.has(order[i - up].id)) up++;
        let down = 1;
        while (i + down < order.length && !ticked.has(order[i + down].id)) down++;
        const over = i - up >= 0 ? 1 / up ** 1.3 : 0;
        const under = i + down < order.length ? 1 / down ** 1.3 : 0;
        kicks.push([row.id, (over - under) * 170]);
      });
      window.clearTimeout(knock.current);
      knock.current = window.setTimeout(() => {
        cue("tap", { emphasis: "subtle" });
        for (const [id, velocity] of kicks) {
          const body = book.current.get(id);
          if (body && Math.abs(velocity) > 4) animate(body.jolt, 0, { type: "spring", stiffness: 480, damping: 17, velocity });
        }
      }, pace * 1000 - 10);
    }
    setUndo(gone);
    setSaid(`${words(gone.length)} deleted`);
    clear();
    onRowsChange(rows.filter((row) => !ticked.has(row.id)));
  };
  React.useEffect(() => () => window.clearTimeout(knock.current), []);
  const restore = () => {
    if (!undo) return;
    cue("open", { emphasis: "subtle" });
    const next = [...rows];
    for (const { row, at } of undo) next.splice(Math.min(at, next.length), 0, row);
    move.current = "all";
    setUndo(null);
    setSaid(`${words(undo.length)} put back`);
    onRowsChange(next);
  };
  // The button that was pressed has gone, so focus is handed to the next sensible one.
  React.useEffect(() => {
    const to = move.current;
    if (!to) return;
    move.current = null;
    (to === "undo" ? undoRef : allRef).current?.focus({ preventScroll: true });
  }, [undo]);
  // The offer to undo lapses, unless it is being considered.
  React.useEffect(() => {
    if (!undo) return;
    const timer = window.setInterval(() => {
      const button = undoRef.current;
      if (button?.matches(":hover") || button === document.activeElement) return;
      setUndo(null);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [undo]);

  const mode = count ? "some" : undo ? "undo" : "rest";
  /** A button in the footer: it pops up in turn, and goes all at once. */
  const pop = (turn: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.12 } }
      : {
          initial: { opacity: 0, scale: 0.7, y: 8 },
          animate: { opacity: 1, scale: 1, y: 0, transition: { type: "spring" as const, visualDuration: 0.3, bounce: 0.42, delay: turn * 0.045, opacity: { duration: 0.12, delay: turn * 0.045 } } },
          exit: { opacity: 0, scale: 0.86, transition: { duration: 0.11 } },
          whileTap: { scale: 0.94 },
        };
  return (
    <div
      className={cn("@container w-full text-(--lib-ink)", className)}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !count) return;
        event.stopPropagation();
        if (barRef.current?.contains(document.activeElement)) allRef.current?.focus({ preventScroll: true });
        clear();
      }}
    >
      <div className="rounded-[15px] micro-well [--panel:var(--lib-tray)] px-[5px]">
        <div role="table" aria-label={label} aria-rowcount={order.length + 1}>
          <div role="rowgroup">
            <div role="row" className="flex h-11 text-[13px]">
              <div role="columnheader" className="flex">
                <Checkbox
                  ref={allRef}
                  checked={all ? true : count ? "indeterminate" : false}
                  aria-label={`Select all ${noun[1]}`}
                  disabled={!order.length}
                  className="grid h-full cursor-pointer place-items-center rounded-[10px] outline-none select-none focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--focus-ring) disabled:cursor-default disabled:opacity-40"
                  style={{ width: HEAD }}
                  onClick={(event) => {
                    event.preventDefault();
                    cue("toggle", { emphasis: "subtle" });
                    setWave(0);
                    setTicked(all ? new Set() : new Set(order.map((row) => row.id)));
                  }}
                >
                  <TickBox state={all ? true : count ? "some" : false} reduce={reduce} />
                </Checkbox>
              </div>
              {columns.map((column, i) => {
                const on = sort?.key === column.key;
                return (
                  <div
                    key={column.key}
                    role="columnheader"
                    aria-sort={!column.sort ? undefined : on ? (sort.down ? "descending" : "ascending") : "none"}
                    className={cn(cellClass(column), i === 0 && "pl-0.5", i === columns.length - 1 && "pr-3.5")}
                    style={{ width: column.width }}
                  >
                    {column.sort ? (
                      <button
                        type="button"
                        className={cn(
                          "group/sort relative flex cursor-pointer items-center rounded-[6px] outline-none select-none transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-2.5 hover:text-(--lib-ink) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--focus-ring)",
                          column.align === "end" && "flex-row-reverse",
                          on ? "text-(--lib-ink)" : "text-(--lib-muted)",
                        )}
                        onClick={() => {
                          cue("toggle", { emphasis: "subtle" });
                          setSort({ key: column.key, down: on ? !sort.down : false, no: (sort?.no ?? 0) + 1 });
                        }}
                      >
                        {column.label}
                        <motion.span
                          aria-hidden
                          className={cn("mx-1 transition-opacity duration-150", on ? "opacity-100" : "opacity-0 group-hover/sort:opacity-50")}
                          initial={false}
                          animate={{ rotate: on && sort.down ? 180 : 0 }}
                          transition={reduce ? { duration: 0 } : { type: "spring", visualDuration: 0.34, bounce: 0.4 }}
                        >
                          <ArrowUp className="size-3" strokeWidth={2.5} />
                        </motion.span>
                      </button>
                    ) : (
                      <span className="text-(--lib-muted)">{column.label}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <div ref={listRef} role="rowgroup" className="relative" style={{ minHeight: ROW * 2 }}>
            <AnimatePresence initial={false}>
              {order.map((row, slot) => (
                <Line
                  key={row.id}
                  row={row}
                  name={name(row)}
                  columns={columns}
                  slot={slot}
                  sorted={sort?.no ?? 0}
                  ticked={ticked.has(row.id)}
                  above={slot > 0 && ticked.has(order[slot - 1].id)}
                  below={slot < order.length - 1 && ticked.has(order[slot + 1].id)}
                  roll={wave === null ? 0 : slot >= wave ? 1 : -1}
                  delay={wave === null ? 0 : Math.abs(slot - wave) * ROLL}
                  pace={pace}
                  book={book}
                  reduce={reduce}
                  onPress={press}
                  onDrag={drag}
                  onDrop={drop}
                  onToggle={toggle}
                />
              ))}
            </AnimatePresence>
            <AnimatePresence>
              {!order.length && (
                <motion.p
                  key="none"
                  className="absolute inset-x-0 top-0 m-0 grid place-items-center text-[14px] text-(--lib-muted)"
                  style={{ height: ROW * 2 }}
                  initial={{ opacity: 0, scale: reduce ? 1 : 0.92 }}
                  animate={{ opacity: 1, scale: 1, transition: { delay: reduce ? 0 : pace + 0.05, duration: 0.2 } }}
                  exit={{ opacity: 0, transition: { duration: 0.08 } }}
                >
                  No {noun[1]} left
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
        <div ref={barRef} role="toolbar" aria-label={`Selected ${noun[1]}`} className="flex h-12 items-center text-[13px]">
          <span className="relative mr-auto h-5 flex-1 pl-3">
            <AnimatePresence initial={false}>
              <motion.span
                key={mode}
                className={cn("absolute flex items-center gap-1 whitespace-nowrap", count ? "text-(--lib-ink)" : "text-(--lib-muted)")}
                initial={{ opacity: 0, y: reduce ? 0 : 7 }}
                animate={{ opacity: 1, y: 0, transition: { duration: reduce ? 0 : 0.2, delay: reduce ? 0 : 0.08, ease: "easeOut" } }}
                exit={{ opacity: 0, y: reduce ? 0 : -7, transition: { duration: reduce ? 0 : 0.1 } }}
              >
                <Odometer value={String(count || undo?.length || order.length)} speed={0.3} reduce={reduce} />
                {mode === "some" ? "selected" : `${(undo?.length ?? order.length) === 1 ? noun[0] : noun[1]}${mode === "undo" ? " deleted" : ""}`}
              </motion.span>
            </AnimatePresence>
          </span>
          <AnimatePresence initial={false} mode="popLayout">
            {mode === "undo" && (
              <motion.button key="undo" ref={undoRef} type="button" className={BUTTON} onClick={restore} {...pop(1)}>
                Undo
              </motion.button>
            )}
            {mode === "some" && (
              <motion.span key="actions" className="flex items-center" exit={{ opacity: 0, transition: { duration: 0.1 } }}>
                {actions.map((action, i) => (
                  <motion.button key={action.label} type="button" aria-label={action.label} className={BUTTON} onClick={() => action.onAction(picked)} {...pop(i)}>
                    {action.icon}
                    <span className="hidden @md:inline">{action.label}</span>
                  </motion.button>
                ))}
                <motion.button
                  type="button"
                  className={cn(BUTTON, "text-(--critical-text) hover:bg-[color-mix(in_oklab,var(--critical-text)_12%,transparent)]")}
                  onClick={destroy}
                  {...pop(actions.length)}
                >
                  <Trash2 /> Delete
                </motion.button>
                <motion.button
                  type="button"
                  aria-label="Clear selection"
                  className={cn(BUTTON, "px-2 text-(--lib-muted) hover:text-(--lib-ink)")}
                  onClick={clear}
                  {...pop(actions.length + 1)}
                >
                  <X />
                </motion.button>
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>
      <span aria-live="polite" className="sr-only">
        {count ? `${count} selected` : said}
      </span>
    </div>
  );
}
