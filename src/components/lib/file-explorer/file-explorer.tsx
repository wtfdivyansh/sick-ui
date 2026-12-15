"use client";

import { play as cue } from "cuelume";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import {
  PiArrowLeftBold,
  PiCaretRightBold,
  PiFileCodeFill,
  PiFileFill,
  PiFileImageFill,
  PiFilePdfFill,
  PiFileTextFill,
  PiFileZipFill,
  PiFolderFill,
  PiFolderOpenFill,
  PiFolderPlusFill,
} from "react-icons/pi";
import { sleek } from "../sleek/sleek";
import { cn } from "../../../lib/utils";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { useRoom } from "../shared/use-room";
import { useAct } from "../morph-kit/glyphs";
import { Listbox, ListboxItem } from "@ui-sdk/react/listbox";
import { InlineMenu, InlineMenuContent, InlineMenuItem, InlineMenuTrigger } from "../shared/inline-menu-parts";
import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";

// A file explorer in the sleek scheme: breadcrumbs on the tray, the folder's
// contents in a white card, details and actions in the footer.
//
// Opening a folder flies its name out of its row and up into the breadcrumbs,
// where it becomes the last crumb; going back flies that crumb down into its row
// in the parent folder. Both flights travel on a layer above the card. When the
// path gets deep, the middle crumbs squeeze into the "…" dots, and squeeze back
// out of them on the way up.
//
// Crumbs are laid out by hand (measured widths, absolute x) rather than by flex,
// so a crumb never appears in one place and then jumps to another.

/* ─── Types & motion config ─────────────────────────────────────────────── */

export type ExplorerSpring = { type: "spring"; visualDuration?: number; bounce?: number; stiffness?: number; damping?: number; mass?: number };

/** Every curve and timing the explorer uses. Pass a partial to `transitions`. */
export type FileExplorerTransitions = {
  /** A folder name flying between its row and the breadcrumbs. */
  flight: ExplorerSpring;
  /** Crumbs sliding, and squeezing into or out of the "…" dots. */
  fold: ExplorerSpring;
  /** Rows shifting when a new folder is inserted. */
  morph: ExplorerSpring;
  /** Menus, dots, new rows and icons popping. */
  pop: ExplorerSpring;
  /** Seconds between rows as a folder's contents come in. */
  stagger: number;
  /** Pixels new rows travel in from (right going deeper, left going back). */
  rise: number;
  /** Pixels the old rows travel out by (left going deeper, right going back). */
  slide: number;
  /** Seconds the new rows take to fade in. */
  fadeIn: number;
  /** Seconds the old rows take to leave. */
  fadeOut: number;
  /** Blur on crumbs squeezing into the dots. */
  blur: number;
  /** How narrow a crumb gets as it squeezes into the dots (1 = full width). */
  squeeze: number;
  /** Seconds between the three dots popping in. */
  dots: number;
};

export const FILE_EXPLORER_TRANSITIONS: FileExplorerTransitions = {
  flight: { type: "spring", visualDuration: 0.46, bounce: 0.14 },
  fold: { type: "spring", visualDuration: 0.44, bounce: 0.12 },
  morph: { type: "spring", visualDuration: 0.4, bounce: 0.16 },
  pop: { type: "spring", visualDuration: 0.32, bounce: 0.36 },
  stagger: 0.028,
  rise: 22,
  slide: 22,
  fadeIn: 0.26,
  fadeOut: 0.14,
  blur: 4,
  squeeze: 0.25,
  dots: 0.05,
};

const MotionConfig = createContext<FileExplorerTransitions>(FILE_EXPLORER_TRANSITIONS);
const useExplorerMotion = () => useContext(MotionConfig);

export type FileExplorerProps = {
  transitions?: Partial<FileExplorerTransitions>;
  className?: string;
};

const FONT = "font-[family-name:var(--font-inter)]";
const FOCUS = "outline-none focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]";
const EASE_OUT = [0.32, 0.72, 0, 1] as const;

/* ─── Geometry ──────────────────────────────────────────────────────────── */

// 400 × 350 in every folder, and narrower where there's less room.
const W = 400;
const HEAD = 48;
const INSET = 6;
const ROW = 40;
const LIST_H = ROW * 6 + 8;
const CARD_H = LIST_H + 2;
const FOOT = 52;
const H = HEAD + CARD_H + FOOT;

// breadcrumbs
const TEXT_H = 20; // line height of a name, in rows and crumbs alike
const CRUMB_Y = (HEAD - 28) / 2; // a crumb's button is 28 tall
const PAD_X = 6; // a crumb button's side padding
const SEP = 16; // the chevron before every crumb but the first
const DOTS_W = 30;
const MAX_NAME = 118;
const BACK_X = 10;
const CRUMBS_X = { root: 14, deep: BACK_X + 28 + 4 };
// a row's name, in section coordinates
const ROW_TEXT_X = INSET + 1 + 4 + 12 + 20 + 12;
const rowTextY = (i: number) => HEAD + 1 + 4 + i * ROW + (ROW - TEXT_H) / 2;
const CRUMB_TEXT_Y = CRUMB_Y + (28 - TEXT_H) / 2;

/* ─── Data ──────────────────────────────────────────────────────────────── */

type Node = { id: string; name: string; kind: "folder" | "file"; size?: string; edited?: string; children?: Node[] };

const f = (name: string, size: string, edited: string): Node => ({ id: `f-${name}`, name, kind: "file", size, edited });
const d = (id: string, name: string, children: Node[], edited = "Yesterday"): Node => ({ id, name, kind: "folder", edited, children });

const TREE: Node = d("root", "Home", [
  d("projects", "Projects", [
    d("ui-lib", "ui-lib", [
      d("src", "src", [
        d("components", "components", [
          d("forms", "forms", [f("Input.tsx", "2.6 KB", "Today"), f("Select.tsx", "4.0 KB", "Today")]),
          f("Button.tsx", "2.1 KB", "12 min ago"),
          f("Card.tsx", "1.4 KB", "1 h ago"),
          f("Dialog.tsx", "3.8 KB", "1 h ago"),
          f("index.ts", "214 B", "Today"),
        ]),
        d("app", "app", [f("layout.tsx", "1.2 KB", "Today"), f("page.tsx", "3.1 KB", "Today"), f("globals.css", "6.4 KB", "Mon")]),
        f("utils.ts", "640 B", "Mon"),
      ]),
      f("package.json", "1.8 KB", "Today"),
      f("README.md", "4.2 KB", "Mon"),
      f("DESIGN.md", "9.7 KB", "Today"),
    ]),
    d("portfolio", "portfolio", [f("index.html", "5.2 KB", "Oct 2"), f("styles.css", "3.3 KB", "Oct 2"), f("hero.png", "1.2 MB", "Oct 1")]),
    d("archive", "Archive", []),
  ]),
  d("documents", "Documents", [
    d("invoices", "Invoices", [f("November.pdf", "182 KB", "Nov 30"), f("October.pdf", "176 KB", "Oct 31"), f("September.pdf", "171 KB", "Sep 30")]),
    f("Resume.pdf", "96 KB", "Sep 12"),
    f("Notes.md", "3.0 KB", "Yesterday"),
  ]),
  d("photos", "Photos", [f("Lisbon.jpg", "4.1 MB", "Aug 3"), f("Kyoto.jpg", "3.6 MB", "Apr 19"), f("Iceland.jpg", "5.2 MB", "Jan 8"), f("Desk.png", "2.2 MB", "Nov 20")]),
  d("downloads", "Downloads", [f("Figma.dmg", "212 MB", "Today"), f("report.pdf", "1.1 MB", "Today"), f("fonts.zip", "8.4 MB", "Yesterday")]),
  f("todo.txt", "412 B", "Today"),
]);

const INDEX = new Map<string, Node>();
(function walk(n: Node) {
  INDEX.set(n.id, n);
  n.children?.forEach(walk);
})(TREE);

function NodeIcon({ node }: { node: Node }) {
  const p = { className: "size-[18px]", "aria-hidden": true } as const;
  if (node.kind === "folder") return <PiFolderFill {...p} />;
  const ext = node.name.split(".").pop()?.toLowerCase() ?? "";
  if (["tsx", "ts", "json", "html", "css", "js"].includes(ext)) return <PiFileCodeFill {...p} />;
  if (ext === "pdf") return <PiFilePdfFill {...p} />;
  if (["jpg", "png", "gif", "webp"].includes(ext)) return <PiFileImageFill {...p} />;
  if (["zip", "dmg"].includes(ext)) return <PiFileZipFill {...p} />;
  if (["md", "txt"].includes(ext)) return <PiFileTextFill {...p} />;
  return <PiFileFill {...p} />;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

type Flight = { n: number; id: string; name: string; from: { x: number; y: number }; to: { x: number; y: number }; up: boolean };
type Spot = { x: number; shown: boolean };

/** Where every crumb of a path sits. Deep paths fold everything between the root and the last two into the
    dots; in a narrow card, whatever doesn't fit folds too. */
function layoutCrumbs(path: string[], width: (id: string) => number, room: number, maxName: number) {
  let tail = path.length > 4 ? 2 : Math.max(1, path.length - 1);
  let out = placeCrumbs(path, width, tail, maxName);
  while (out.end > room - 8 && tail > 1) out = placeCrumbs(path, width, --tail, maxName);
  return out;
}
/** The root, the dots if anything's folded, then the last `tail` folders. */
function placeCrumbs(path: string[], width: (id: string) => number, tail: number, maxName: number) {
  const x0 = path.length > 1 ? CRUMBS_X.deep : CRUMBS_X.root;
  const folded = path.length > tail + 1;
  const spots: Record<string, Spot> = {};
  let x = x0;
  let dotsX = 0;
  path.forEach((id, i) => {
    const hide = folded && i > 0 && i < path.length - tail;
    if (hide) {
      if (!dotsX) {
        dotsX = x;
        x += SEP + DOTS_W;
      }
      spots[id] = { x: dotsX, shown: false };
      return;
    }
    spots[id] = { x, shown: true };
    x += (i === 0 ? 0 : SEP) + Math.min(width(id), maxName) + PAD_X * 2;
  });
  return { spots, folded, dotsX, end: x };
}
/** Where a crumb's name text starts. */
const textX = (spot: Spot, first: boolean) => spot.x + (first ? 0 : SEP) + PAD_X;

/* ─── The explorer ──────────────────────────────────────────────────────── */

export function FileExplorer({ transitions, className }: FileExplorerProps) {
  const reduce = useReduceMotion();
  const m = useMemo(() => ({ ...FILE_EXPLORER_TRANSITIONS, ...transitions }), [transitions]);

  const [path, setPath] = useState<string[]>(["root"]);
  const [dir, setDir] = useState<1 | -1>(1);
  const [sel, setSel] = useState<string | null>(null);
  const [made, setMade] = useState<Record<string, Node[]>>({});
  const [names, setNames] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [widths, setWidths] = useState<Record<string, number>>({});
  const [announce, setAnnounce] = useState("");
  const count = useRef(0);
  const flights = useRef(0);
  const root = useRef<HTMLElement>(null);
  const room = useRoom(root, W);
  const tight = room < 360;
  const maxName = tight ? 84 : MAX_NAME;
  const list = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  // after moving folders, keep keyboard focus in the list instead of losing it with the old rows
  const keepFocus = () => {
    refocus.current = !!root.current?.contains(document.activeElement);
  };

  const node = (id: string) => INDEX.get(id) ?? Object.values(made).flat().find((n) => n.id === id)!;
  const nameOf = (id: string) => names[id] ?? node(id).name;
  const kids = (id: string) => [...(made[id] ?? []), ...(node(id).children ?? [])];
  const width = (id: string) => widths[id] ?? nameOf(id).length * 7.6;
  const cur = path[path.length - 1];
  const items = kids(cur);
  const selected = sel ? items.find((n) => n.id === sel) : undefined;
  const crumbs = layoutCrumbs(path, width, room, maxName);

  /* moving */
  const fly = (id: string, from: { x: number; y: number }, to: { x: number; y: number }, up: boolean) => {
    if (reduce) return;
    flights.current += 1;
    setFlight({ n: flights.current, id, name: nameOf(id), from, to, up });
  };
  const openFolder = (id: string, from?: { x: number; y: number }) => {
    const next = [...path, id];
    const spot = layoutCrumbs(next, width, room, maxName).spots[id];
    const i = items.findIndex((n) => n.id === id);
    fly(id, from ?? { x: ROW_TEXT_X, y: rowTextY(Math.max(0, i)) }, { x: textX(spot, false), y: CRUMB_TEXT_Y }, true);
    keepFocus();
    setDir(1);
    setPath(next);
    setSel(null);
    setMenu(false);
    setEditing(null);
    setAnnounce(`${nameOf(id)}, ${plural(kids(id).length, "item")}`);
  };
  const goTo = (depth: number) => {
    if (depth < 0 || depth >= path.length - 1) return;
    cue("navigate", { direction: "back" });
    const leaving = path[depth + 1];
    const parent = path[depth];
    const spot = crumbs.spots[leaving];
    const from = spot.shown ? { x: textX(spot, false), y: CRUMB_TEXT_Y } : { x: crumbs.dotsX + SEP + 4, y: CRUMB_TEXT_Y };
    const i = kids(parent).findIndex((n) => n.id === leaving);
    if (i >= 0 && i < 6) fly(leaving, from, { x: ROW_TEXT_X, y: rowTextY(i) }, false);
    keepFocus();
    setDir(-1);
    setPath(path.slice(0, depth + 1));
    setSel(leaving);
    setMenu(false);
    setEditing(null);
    setAnnounce(`${nameOf(parent)}, ${plural(kids(parent).length, "item")}`);
  };
  const up = () => goTo(path.length - 2);
  const activate = (n: Node, from?: { x: number; y: number }) => (cue(n.kind === "folder" ? "navigate" : "open"), n.kind === "folder" ? openFolder(n.id, from) : setAnnounce(`Opening ${nameOf(n.id)}…`));
  const fromEl = (el: HTMLElement | null) => {
    const r = el?.getBoundingClientRect();
    const o = root.current?.getBoundingClientRect();
    return r && o ? { x: r.left - o.left, y: r.top - o.top } : undefined;
  };

  const newFolder = () => {
    cue("success", { emphasis: "subtle" });
    count.current += 1;
    const n: Node = { id: `new-${count.current}`, name: "Untitled folder", kind: "folder", edited: "Just now", children: [] };
    setMade((mm) => ({ ...mm, [cur]: [n, ...(mm[cur] ?? [])] }));
    setSel(n.id);
    setEditing(n.id);
  };
  const rename = (id: string, value: string) => {
    const name = value.trim() || "Untitled folder";
    setNames((nn) => ({ ...nn, [id]: name }));
    setEditing(null);
    setAnnounce(`Created ${name}`);
  };

  const onListKey = (e: KeyboardEvent) => {
    if (editing) return;
    if ((e.key === "Enter" || e.key === "ArrowRight") && selected) {
      e.preventDefault();
      activate(selected);
    } else if (e.key === "Backspace" || e.key === "ArrowLeft") {
      e.preventDefault();
      up();
    }
  };

  useEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    list.current?.focus({ preventScroll: true });
  }, [cur]);

  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const t = reduce || !ready ? { duration: 0 } : m.fold;
  const hidden = path.filter((id) => crumbs.spots[id] && !crumbs.spots[id].shown);
  const measured = [...new Set([...path, ...items.filter((n) => n.kind === "folder").map((n) => n.id)])];

  return (
    <MotionConfig.Provider value={m}>
      <section
        ref={root}
        aria-label="Files"
        className={cn(sleek, FONT, "relative select-none [-webkit-touch-callout:none]", className)}
        style={{ width: room, height: H, opacity: ready ? 1 : 0 }}
      >
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>

        {/* names measured once, so crumbs can be placed exactly */}
        <span aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex flex-col">
          {measured.map((id) => (
            <Measure key={`${id}:${nameOf(id)}`} onWidth={(w) => setWidths((ww) => (ww[id] === w ? ww : { ...ww, [id]: w }))}>
              <span className="text-[14.5px] leading-5 whitespace-nowrap">{nameOf(id)}</span>
            </Measure>
          ))}
        </span>

        <div className="absolute inset-0 overflow-hidden rounded-[18px] bg-[var(--sk-tray)]" style={{ boxShadow: "var(--sk-tray-edge)" }}>
          {/* back */}
          <AnimatePresence initial={false}>
            {path.length > 1 && (
              <motion.span
                key="back"
                className="absolute"
                style={{ left: BACK_X, top: (HEAD - 28) / 2 }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -4 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -4 }}
                transition={m.pop}
              >
                <IconButton label="Back" onClick={up}>
                  <PiArrowLeftBold className="size-[14px]" aria-hidden />
                </IconButton>
              </motion.span>
            )}
          </AnimatePresence>

          {/* breadcrumbs */}
          <nav aria-label="Breadcrumbs" className="pointer-events-none absolute inset-x-0 top-0 z-20" style={{ height: HEAD }}>
            <div role="list" className="absolute inset-0">
            <AnimatePresence initial={false} custom={flight}>
              {path.map((id, i) => (
                <Crumb
                  key={id}
                  id={id}
                  name={nameOf(id)}
                  first={i === 0}
                  last={i === path.length - 1}
                  spot={crumbs.spots[id]}
                  maxName={maxName}
                  dotsX={crumbs.dotsX}
                  waiting={flight?.up === true && flight.id === id}
                  onClick={() => goTo(i)}
                  transition={t}
                  reduce={reduce}
                />
              ))}
            </AnimatePresence>
            <AnimatePresence initial={false}>
              {crumbs.folded && (
                <Dots
                  key="dots"
                  x={crumbs.dotsX}
                  open={menu}
                  onToggle={() => setMenu((v) => !v)}
                  onClose={() => setMenu(false)}
                  items={hidden.map((h) => ({ id: h, name: nameOf(h) }))}
                  onPick={(h) => goTo(path.indexOf(h))}
                  transition={t}
                  reduce={reduce}
                />
              )}
            </AnimatePresence>
            </div>
          </nav>

          {/* the folder's contents */}
          <div
            className="absolute overflow-hidden rounded-[14px] bg-[var(--sk-card)]"
            style={{ left: INSET, top: HEAD, width: room - INSET * 2, height: CARD_H, boxShadow: "0 0 0 1px var(--sk-border), var(--sk-shadow)" }}
          >
            <AnimatePresence initial={false} custom={dir}>
              <Listbox
                key={cur}
                ref={list}
                virtualFocus
                value={sel ?? null}
                onValueChange={(next) => { cue("select", { emphasis: "subtle" }); setSel(next); }}
                aria-label={`${nameOf(cur)}: ${plural(items.length, "item")}`}
                // Opening a folder and going up are the explorer's own keys; ui-sdk moves the selection.
                onKeyDown={onListKey}
                className={cn("absolute inset-0 overflow-y-auto p-1 [scrollbar-width:none]", FOCUS, "focus-visible:[outline-offset:-2px]")}
                render={
                  <motion.div
                    custom={dir}
                    variants={{ gone: (d: 1 | -1) => ({ opacity: 0, x: reduce ? 0 : -d * m.slide, transition: { duration: m.fadeOut, ease: EASE_OUT } }) }}
                    exit="gone"
                  />
                }
              >
                {items.length === 0 ? (
                  <Empty reduce={reduce} />
                ) : (
                  // no initial={false} here: this presence is new with every folder, and the rows must animate in
                  <AnimatePresence>
                    {items.map((n, i) => (
                      <FileRow
                        key={n.id}
                        node={n}
                        name={nameOf(n.id)}
                        index={i}
                        dir={dir}
                        count={n.kind === "folder" ? kids(n.id).length : 0}
                        selected={sel === n.id}
                        editing={editing === n.id}
                        landing={flight?.up === false && flight.id === n.id}
                        onSelect={() => setSel(n.id)}
                        onActivate={(el) => activate(n, fromEl(el))}
                        onRename={(v) => rename(n.id, v)}
                        reduce={reduce}
                      />
                    ))}
                  </AnimatePresence>
                )}
              </Listbox>
            </AnimatePresence>
          </div>

          {/* footer */}
          <div className="absolute inset-x-0 flex items-center justify-between gap-3 pr-3 pl-5" style={{ top: HEAD + CARD_H, height: FOOT }}>
            <AnimatePresence mode="popLayout" initial={false}>
              {selected && !editing ? (
                <motion.span
                  key={`sel-${selected.id}`}
                  className="flex min-w-0 items-center gap-2 text-[13px]"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                >
                  <span className="truncate text-[var(--sk-ink)]">{nameOf(selected.id)}</span>
                  <span className="shrink-0 text-[var(--sk-muted)]">
                    {selected.kind === "folder" ? plural(kids(selected.id).length, "item") : selected.size}
                    {tight ? null : ` · ${selected.edited}`}
                  </span>
                </motion.span>
              ) : (
                <motion.span
                  key="count"
                  className="flex items-center gap-2 text-[13px] text-[var(--sk-muted)]"
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                >
                  <span className="tabular-nums">
                    <NumberFlow value={items.length} animated={!reduce} /> {items.length === 1 ? "item" : "items"}
                  </span>
                  {tight ? null : <span className="text-[var(--sk-muted)]" aria-hidden>{path.length > 1 ? "↵ open · ⌫ back" : "↵ open"}</span>}
                </motion.span>
              )}
            </AnimatePresence>
            <span className="flex shrink-0 items-center gap-2">
              <PlainButton
                label="New folder"
                onClick={newFolder}
                disabled={!!editing}
                reduce={reduce}
                icon={<PiFolderPlusFill className="size-[15px] text-[var(--sk-icon)]" aria-hidden />}
              >
                New folder
              </PlainButton>
            </span>
          </div>
        </div>

        {/* the flying name, above everything */}
        {flight && (
          <motion.span
            key={flight.n}
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 z-30 block truncate text-[14.5px] leading-5 whitespace-nowrap text-[var(--sk-ink)]"
            style={{ maxWidth: maxName }}
            initial={{ x: flight.from.x, y: flight.from.y }}
            animate={{ x: flight.to.x, y: flight.to.y }}
            transition={m.flight}
            onAnimationComplete={() => setFlight((fl) => (fl?.n === flight.n ? null : fl))}
          >
            {flight.name}
          </motion.span>
        )}
      </section>
    </MotionConfig.Provider>
  );
}

/* ─── Breadcrumbs ───────────────────────────────────────────────────────── */

/**
 * A crumb at a hand-computed x. Folded, it squeezes into the dots: it slides to
 * them, narrows, blurs and fades. A crumb whose name is still flying up waits
 * invisible until the name lands; one flying back down hides at once.
 */
function Crumb({
  id,
  name,
  first,
  last,
  spot,
  maxName,
  dotsX,
  waiting,
  onClick,
  transition,
  reduce,
}: {
  id: string;
  name: string;
  first: boolean;
  last: boolean;
  spot: Spot;
  maxName: number;
  dotsX: number;
  waiting: boolean;
  onClick: () => void;
  transition: object;
  reduce: boolean;
}) {
  const m = useExplorerMotion();
  const squeeze = !spot.shown;
  return (
    <motion.span
      custom={id}
      role="listitem"
      aria-hidden={squeeze || undefined}
      className={cn("absolute top-0 left-0 flex items-center", !squeeze && "pointer-events-auto")}
      style={{ top: CRUMB_Y, height: 28, originX: 0 }}
      initial={{ x: spot.x, opacity: 0 }}
      animate={
        squeeze
          ? { x: dotsX + 4, opacity: 0, scaleX: m.squeeze, filter: `blur(${reduce ? 0 : m.blur}px)` }
          : { x: spot.x, opacity: 1, scaleX: 1, filter: "blur(0px)" }
      }
      variants={{
        gone: (fl: Flight | null) => (fl && !fl.up && fl.id === id ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: spot.x - 6, transition: { duration: 0.14 } }),
      }}
      exit="gone"
      transition={{ ...transition, opacity: { duration: squeeze ? 0.16 : 0.22, delay: squeeze ? 0 : 0.06 } }}
    >
      {!first && <PiCaretRightBold className="mx-[3px] size-[10px] shrink-0 text-[var(--sk-subtle)]" aria-hidden />}
      <Button
        disabled={last || squeeze}
        tabIndex={squeeze ? -1 : undefined}
        aria-current={last ? "page" : undefined}
        onClick={onClick}
        className={cn("flex h-7 items-center rounded-[7px] transition-colors duration-150", FOCUS, last || squeeze ? "cursor-default" : "cursor-pointer hover:bg-[var(--sk-active)]")}
        style={{ paddingInline: PAD_X }}
      >
        <span
          className="block truncate text-[14.5px] leading-5 whitespace-nowrap transition-colors duration-200"
          style={{ maxWidth: maxName, color: last ? "var(--sk-ink)" : "var(--sk-muted)", visibility: waiting ? "hidden" : "visible" }}
        >
          {name}
        </span>
      </Button>
    </motion.span>
  );
}

/** The "…" the middle crumbs squeeze into: three dots that pop in as they arrive, and a menu of what's inside. */
function Dots({
  x,
  open,
  onToggle,
  onClose,
  items,
  onPick,
  transition,
  reduce,
}: {
  x: number;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  items: { id: string; name: string }[];
  onPick: (id: string) => void;
  transition: object;
  reduce: boolean;
}) {
  const m = useExplorerMotion();
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  // Focus the first folder when the menu opens; ui-sdk's layer handles Escape and outside presses.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);
  return (
    <InlineMenu
      ref={ref}
      open={open}
      onOpenChange={(next) => (next ? onToggle() : onClose())}
      onAction={(id) => onPick(id)}
      role="listitem"
      className="pointer-events-auto absolute top-0 left-0 flex items-center"
      render={
        <motion.span
          style={{ top: CRUMB_Y, height: 28 }}
          initial={{ x, opacity: 1 }}
          animate={{ x, opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.14 } }}
          transition={transition}
        />
      }
    >
      <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2, delay: 0.08 }} className="grid place-items-center">
        <PiCaretRightBold className="mx-[3px] size-[10px] shrink-0 text-[var(--sk-subtle)]" aria-hidden />
      </motion.span>
      <InlineMenuTrigger
        ref={trigger}
        aria-label={`${items.length} more folders`}
        className={cn(
          "flex h-7 cursor-pointer items-center justify-center gap-[3px] rounded-[7px] text-[var(--sk-muted)] transition-colors duration-150 hover:bg-[var(--sk-active)] hover:text-[var(--sk-ink)]",
          FOCUS,
          open && "bg-[var(--sk-active)] text-[var(--sk-ink)]",
        )}
        style={{ width: DOTS_W }}
      >
        {[0, 1, 2].map((k) => (
          <motion.span
            key={k}
            className="size-[3.5px] rounded-full bg-current"
            initial={reduce ? { opacity: 0 } : { scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ ...m.pop, delay: reduce ? 0 : 0.14 + k * m.dots }}
          />
        ))}
      </InlineMenuTrigger>
      <AnimatePresence>
        {open && (
          <InlineMenuContent
            key="menu"
            ref={menuRef}
            aria-label="Folders in between"
            className="absolute top-9 left-3 z-10 flex min-w-[160px] origin-top-left flex-col rounded-[10px] bg-[var(--sk-card)] p-1"
            render={
              <motion.span
                style={{ boxShadow: "0 0 0 1px var(--sk-border), var(--sk-lift)" }}
                initial={{ opacity: 0, scale: 0.94, y: -4 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.1 } }}
                transition={m.pop}
              />
            }
          >
            {items.map((it) => (
              <InlineMenuItem
                key={it.id}
                value={it.id}
                className={cn("flex h-8 cursor-pointer items-center gap-2 rounded-[7px] px-2 text-left text-[14px] text-[var(--sk-ink)] hover:bg-[var(--sk-active)]", FOCUS)}
              >
                <PiFolderFill className="size-[15px] text-[var(--sk-muted)]" aria-hidden />
                {it.name}
              </InlineMenuItem>
            ))}
          </InlineMenuContent>
        )}
      </AnimatePresence>
    </InlineMenu>
  );
}

/* ─── Rows ──────────────────────────────────────────────────────────────── */

function FileRow({
  node,
  name,
  index,
  dir,
  count,
  selected,
  editing,
  landing,
  onSelect,
  onActivate,
  onRename,
  reduce,
}: {
  node: Node;
  name: string;
  index: number;
  dir: 1 | -1;
  count: number;
  selected: boolean;
  editing: boolean;
  landing: boolean;
  onSelect: () => void;
  onActivate: (nameEl: HTMLElement | null) => void;
  onRename: (v: string) => void;
  reduce: boolean;
}) {
  const m = useExplorerMotion();
  const { act, handlers } = useAct();
  const nameRef = useRef<HTMLSpanElement>(null);
  const folder = node.kind === "folder";
  const fresh = node.id.startsWith("new-") && editing;
  const delay = reduce ? 0 : 0.06 + Math.min(index, 8) * m.stagger;
  const enter = reduce ? { opacity: 0 } : { opacity: 0, x: dir * m.rise };
  const shown = { opacity: 1, x: 0, transition: { duration: m.fadeIn, ease: EASE_OUT, delay } };
  return (
    <ListboxItem
      id={`fe-row-${node.id}`}
      value={node.id}
      {...handlers}
      onClick={() => (folder ? onActivate(nameRef.current) : onSelect())}
      onDoubleClick={() => !folder && onActivate(null)}
      className="group relative flex cursor-pointer items-center gap-3 rounded-[9px] px-3"
      render={
        <motion.div
          layout="position"
          initial={fresh && !reduce ? { opacity: 0, scale: 0.96 } : false}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
          transition={{ layout: reduce ? { duration: 0 } : m.morph, ...m.pop }}
          style={{ height: ROW }}
        />
      }
    >
      <span aria-hidden className={cn("absolute inset-0 rounded-[9px] transition-colors duration-150", selected ? "bg-[var(--sk-active)]" : "group-hover:bg-[var(--sk-hover)]")} />
      <motion.span className="relative grid w-5 shrink-0 place-items-center" initial={enter} animate={shown} style={{ color: folder ? "var(--sk-muted)" : "var(--sk-icon)" }}>
        <motion.span animate={{ scale: act === "tap" ? 0.85 : 1, rotate: folder && act === "hover" ? -6 : 0 }} transition={m.pop} className="grid place-items-center">
          <NodeIcon node={node} />
        </motion.span>
      </motion.span>
      {editing ? (
        <Input
          autoFocus
          defaultValue={name}
          aria-label="Folder name"
          onFocus={(e) => e.currentTarget.select()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "Enter" || e.key === "Escape") onRename(e.currentTarget.value);
          }}
          onBlur={(e) => onRename(e.currentTarget.value)}
          className="relative -mx-1.5 h-7 min-w-0 flex-1 rounded-[6px] bg-[var(--sk-card)] px-1.5 text-[14.5px] text-[var(--sk-ink)] outline-none select-text [box-shadow:0_0_0_1px_var(--sk-border-strong),0_0_0_3px_var(--sk-active)]"
        />
      ) : (
        <span className="relative min-w-0 flex-1">
          <motion.span
            ref={nameRef}
            initial={landing ? { opacity: 1, x: 0 } : enter}
            animate={landing ? { opacity: 1, x: 0, transition: { duration: 0 } } : shown}
            style={{ visibility: landing ? "hidden" : "visible" }}
            className="block w-fit max-w-full truncate text-[14.5px] leading-5 whitespace-nowrap text-[var(--sk-ink)]"
          >
            {name}
          </motion.span>
        </span>
      )}
      <motion.span className="relative flex shrink-0 items-center gap-2 text-[13px] text-[var(--sk-muted)] tabular-nums" initial={enter} animate={shown}>
        {folder ? plural(count, "item") : node.size}
        {folder && (
          <motion.span animate={{ x: act === "hover" ? 2 : 0 }} transition={m.pop} className="grid place-items-center">
            <PiCaretRightBold className="size-[11px]" aria-hidden />
          </motion.span>
        )}
      </motion.span>
    </ListboxItem>
  );
}

function Empty({ reduce }: { reduce: boolean }) {
  return (
    <motion.div
      className="flex h-full flex-col items-center justify-center gap-2 text-center"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_OUT, delay: 0.1 }}
    >
      <span className="mb-1 grid size-10 place-items-center rounded-[11px] bg-[var(--sk-sunken)] text-[var(--sk-icon)] [box-shadow:inset_0_0_0_1px_var(--sk-border)]">
        <PiFolderOpenFill className="size-[20px]" aria-hidden />
      </span>
      <span className="text-[14.5px] text-[var(--sk-ink)]">This folder is empty</span>
      <span className="max-w-[240px] text-[13px] leading-[18px] text-[var(--sk-muted)]">Make a folder with New folder below, or go back with ⌫.</span>
    </motion.div>
  );
}

/* ─── Parts ─────────────────────────────────────────────────────────────── */

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Button
      aria-label={label}
      onClick={onClick}
      className={cn(
        "grid size-7 shrink-0 cursor-pointer place-items-center rounded-[8px] text-[var(--sk-muted)] transition-colors duration-150 hover:bg-[var(--sk-active)] hover:text-[var(--sk-ink)]",
        FOCUS,
      )}
      render={<motion.button whileTap={{ scale: 0.9 }} />}
    >
      {children}
    </Button>
  );
}

function PlainButton({ children, label, onClick, disabled, icon, reduce }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean; icon?: ReactNode; reduce: boolean }) {
  const m = useExplorerMotion();
  return (
    <Button
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-8 shrink-0 items-center gap-1.5 rounded-[9px] bg-[var(--sk-card)] pr-3 pl-[9px] text-[13.5px] whitespace-nowrap text-[var(--sk-ink)]",
        FOCUS,
        disabled ? "cursor-default" : "cursor-pointer",
      )}
      render={<motion.button animate={{ opacity: disabled ? 0.5 : 1 }} whileTap={disabled || reduce ? undefined : { scale: 0.96 }} transition={m.pop} style={{ boxShadow: "0 0 0 1px var(--sk-border-strong), var(--sk-shadow)" }} />}
    >
      {icon}
      {children}
    </Button>
  );
}

/** Reports its content's width (unaffected by transforms). */
function Measure({ children, onWidth }: { children: ReactNode; onWidth: (w: number) => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cb = useRef(onWidth);
  useLayoutEffect(() => {
    cb.current = onWidth;
  });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => cb.current(el.offsetWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <span ref={ref} className="inline-flex self-start">
      {children}
    </span>
  );
}
