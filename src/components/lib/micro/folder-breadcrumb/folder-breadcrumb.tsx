"use client";

import { AnimatePresence, animate, motion, useIsPresent, useMotionValue, useTransform } from "motion/react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type FolderCrumb = { id: string; label: string };

export type FolderBreadcrumbProps = {
  /** From the top down. Add to the end to go deeper, cut it short to go back. */
  items: FolderCrumb[];
  onNavigate?: (item: FolderCrumb, index: number) => void;
  /** What is in a folder. Every open one is drawn, as each shows when those in front drop away. */
  children: (item: FolderCrumb, index: number) => React.ReactNode;
  /** Height of the whole stack, in px. */
  height?: number;
  className?: string;
};

const TAB = 40;
const CORNER = 18;
/** The tab's own corner, and the curve it stands on. */
const TOP = 12;
const FOOT = 10;
const PAD = 18;
/** Beside the name once the row is full. */
const TIGHT = 8;
const NARROWEST = 40;
const MOVE = { type: "spring", visualDuration: 0.3, bounce: 0.16 } as const;

/** A folder: a tab at `x`, `w` wide, standing on a sheet `W` by `H`. */
function outline(x: number, w: number, W: number, H: number) {
  const r = Math.max(0, W - CORNER);
  const left =
    x < 1
      ? `M0 ${H - CORNER}V${TOP}Q0 0 ${TOP} 0`
      : `M0 ${H - CORNER}V${TAB + CORNER}Q0 ${TAB} ${Math.min(CORNER, x - FOOT)} ${TAB}H${x - FOOT}Q${x} ${TAB} ${x} ${TAB - FOOT}V${TOP}Q${x} 0 ${x + TOP} 0`;
  return `${left}H${x + w - TOP}Q${x + w} 0 ${x + w} ${TOP}V${TAB - FOOT}Q${x + w} ${TAB} ${x + w + FOOT} ${TAB}H${r}Q${W} ${TAB} ${W} ${TAB + CORNER}V${H - CORNER}Q${W} ${H} ${r} ${H}H${CORNER}Q0 ${H} 0 ${H - CORNER}Z`;
}

function Folder({
  item,
  index,
  count,
  x,
  w,
  pad,
  wide,
  height,
  reduce,
  onPick,
  children,
}: {
  item: FolderCrumb;
  index: number;
  count: number;
  x: number;
  w: number;
  pad: number;
  wide: number;
  height: number;
  /** Told rather than asked, as it has to be known before the first frame of coming in. */
  reduce: boolean;
  onPick: () => void;
  children: React.ReactNode;
}) {
  const present = useIsPresent();
  const behind = count - 1 - index;
  const front = behind === 0;
  const left = useMotionValue(x);
  const long = useMotionValue(w);
  const d = useTransform(() => outline(left.get(), long.get(), wide, height));

  // Tabs budge up when the row gets full. A folder that has only just been measured is put straight there.
  const known = React.useRef(false);
  React.useEffect(() => {
    if (!known.current || reduce) {
      left.jump(x);
      long.jump(w);
    } else {
      animate(left, x, MOVE);
      animate(long, w, MOVE);
    }
    if (wide) known.current = true;
  }, [x, w, wide, reduce, left, long]);

  return (
    <motion.li
      inert={!present}
      className="pointer-events-none absolute inset-0"
      style={{ zIndex: index }}
      initial={reduce ? { opacity: 0 } : { y: height }}
      animate={{ y: 0, opacity: 1 }}
      exit={
        reduce
          ? { opacity: 0, transition: { duration: 0.12 } }
          : // Let go, front one first, and gone under its own weight.
            { y: height, transition: { duration: 0.3, ease: [0.45, 0, 0.8, 0.5], delay: behind * 0.055 } }
      }
      transition={reduce ? { duration: 0.12 } : { type: "spring", visualDuration: 0.34, bounce: 0.2 }}
    >
      <svg
        aria-hidden
        className="absolute inset-0 size-full overflow-visible fill-current transition-colors duration-200"
        // Each one further back is a shade deeper into the tray.
        style={{
          color: `color-mix(in oklab, var(--lib-field), var(--lib-layer-back) ${front ? 0 : Math.min(100, 40 + behind * 20)}%)`,
        }}
      >
        <motion.path d={d} />
        {/* Carries the sheet on below, so a springy landing never lifts it off the bottom. */}
        <rect y={height - CORNER} width={wide} height={CORNER * 2} />
      </svg>
      <motion.button
        type="button"
        data-tab={item.id}
        aria-current={front ? "page" : undefined}
        onClick={onPick}
        className={cn(
          "pointer-events-auto absolute top-0 left-0 truncate rounded-t-xl text-left text-[14px] font-medium outline-2 -outline-offset-3 outline-transparent transition-colors duration-150 select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-focus-ring",
          front ? "text-(--lib-ink)" : "cursor-pointer text-(--lib-muted) hover:text-(--lib-ink)",
        )}
        style={{ x: left, width: long, height: TAB, paddingInline: pad }}
      >
        {item.label}
      </motion.button>
      <div
        inert={!front}
        className="pointer-events-auto absolute inset-x-0 bottom-0 overflow-y-auto p-2"
        style={{ top: TAB }}
      >
        {children}
      </div>
    </motion.li>
  );
}

/**
 * A breadcrumb that is a stack of folders. Every step of the path is a folder with its tab showing
 * behind the next. Go back and the ones in front are let go and drop out of sight, uncovering the
 * one you picked as you left it; go deeper and a new one is slid up in front.
 */
export function FolderBreadcrumb({ items, onNavigate, children, height = 264, className }: FolderBreadcrumbProps) {
  const reduce = useReduceMotion();
  const rootRef = React.useRef<HTMLElement>(null);
  const rulerRef = React.useRef<HTMLDivElement>(null);
  const [wide, setWide] = React.useState(0);
  const [text, setText] = React.useState<number[]>([]);
  const names = items.map((item) => item.label).join("\n");

  React.useLayoutEffect(() => {
    const read = () => {
      setWide(rootRef.current!.offsetWidth);
      setText([...rulerRef.current!.children].map((el) => el.getBoundingClientRect().width));
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(rootRef.current!);
    // Names change width when the typeface arrives.
    watch.observe(rulerRef.current!);
    return () => watch.disconnect();
  }, [names]);

  // Each tab as wide as its name; if they don't all fit, the ones behind give way.
  const full = items.map((item, i) => Math.ceil((text[i] ?? item.label.length * 8) + 0.5) + PAD * 2);
  const last = full[full.length - 1] ?? 0;
  const before = full.slice(0, -1).reduce((sum, w) => sum + w, 0);
  const room = wide - last - FOOT - CORNER;
  const squeeze = wide && before > room ? Math.max(0, room) / before : 1;
  const widths = full.map((w, i) => (i === full.length - 1 ? w : Math.max(NARROWEST, w * squeeze)));
  const places = widths.map((_, i) => widths.slice(0, i).reduce((sum, w) => sum + w, 0));

  // The folder that had the focus is covered or gone, so the one now in front takes it.
  const here = items[items.length - 1]?.id;
  const held = React.useRef(false);
  React.useEffect(() => {
    if (!held.current) return;
    held.current = false;
    rootRef.current?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(here)}"]`)?.focus({ preventScroll: true });
  }, [here]);

  return (
    <nav
      ref={rootRef}
      aria-label="Breadcrumb"
      onClickCapture={(event) => {
        // Only from the keyboard: a pointer has no need of the ring.
        held.current = event.detail === 0;
      }}
      className={cn(
        "folder-breadcrumb-root relative w-full overflow-hidden rounded-[18px] [--lib-layer-back:color-mix(in_oklab,var(--lib-tray),var(--lib-ink)_7%)] dark:[--lib-layer-back:color-mix(in_oklab,var(--lib-tray),var(--ground)_35%)]",
        className,
      )}
      style={{ height }}
    >
      <div ref={rulerRef} aria-hidden className="invisible absolute flex w-max">
        {items.map((item) => (
          <span key={item.id} className="text-[14px] font-medium whitespace-nowrap">
            {item.label}
          </span>
        ))}
      </div>
      <ol className="m-0 list-none p-0">
        <AnimatePresence initial={false}>
          {items.map((item, i) => (
            <Folder
              key={item.id}
              item={item}
              index={i}
              count={items.length}
              x={places[i]}
              w={widths[i]}
              pad={Math.min(PAD, Math.max(TIGHT, (widths[i] - full[i]) / 2 + PAD))}
              wide={wide}
              height={height}
              reduce={reduce}
              onPick={() => {
                if (i === items.length - 1) return;
                cue("select", { pitch: -2 });
                onNavigate?.(item, i);
              }}
            >
              {children(item, i)}
            </Folder>
          ))}
        </AnimatePresence>
      </ol>
    </nav>
  );
}
