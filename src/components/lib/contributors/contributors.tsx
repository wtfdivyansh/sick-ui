"use client";

import { play as cue } from "cuelume";
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from "motion/react";
import NumberFlow from "@number-flow/react";
import { PiArrowsLeftRightBold, PiCaretDownFill, PiCaretLeftBold, PiCaretUpFill, PiCheckBold, PiGithubLogoFill, PiStarFill } from "react-icons/pi";
import { sleek } from "../sleek/sleek";
import { cn } from "../../../lib/utils";
import { useReduceMotion } from "../shared/use-reduce-motion";
import { useRoom } from "../shared/use-room";
import { SegmentedControl, SegmentedControlItem } from "@ui-sdk/react/segmented-control";
import { InlineDialog } from "../shared/inline-dialog-parts";
import { Button } from "@ui-sdk/react/button";

// A repository's contributors, ranked, in the sleek scheme. One card, six states,
// each with the motion that suits it:
//
//   repos     pick a repository; its name flies up into the header title
//   loading   skeleton rows under a moving sheen; real rows sharpen in, one by one
//   ranking   rows physically re-sort (FLIP) when the metric or period changes;
//             dithered bars grow, numbers roll, ▲/▼ badges say who moved
//   detail    the tapped row's outline expands to fill the card while its avatar,
//             name and handle fly into the detail header (and back on close)
//   picking   rank numbers turn into checkboxes; the footer counts to two
//   compare   the two people slide in from opposite sides and meet at the
//             VS label; each metric's bars grow outward from the centre
//
// Every bar is dithered (ordered 4×4 Bayer), thinning away from a solid leading edge.

/* ─── Types & motion config ─────────────────────────────────────────────── */

export type ContribSpring = { type: "spring"; visualDuration?: number; bounce?: number; stiffness?: number; damping?: number; mass?: number };

/** Every curve and timing the card uses. Pass a partial to `transitions`. */
export type ContributorsTransitions = {
  /** Rows re-sorting when the metric or period changes. */
  reorder: ContribSpring;
  /** Bars changing length. */
  bars: ContribSpring;
  /** A row's outline expanding into the detail view, and back. */
  expand: ContribSpring;
  /** Shared elements flying: repo name ↔ header, avatar/name/handle ↔ detail. */
  flight: ContribSpring;
  /** Badges, checkboxes, avatars and pills popping. */
  pop: ContribSpring;
  /** Seconds the skeleton shows before the data arrives. */
  loading: number;
  /** Seconds one sweep of the skeleton sheen takes. */
  sheen: number;
  /** Seconds between rows as they arrive. */
  stagger: number;
  /** Seconds between activity squares along the diagonal ripple. */
  ripple: number;
  /** Seconds between the head-to-head metric rows. */
  compareStagger: number;
  /** Seconds the ▲/▼ movement badges stay after a re-sort. */
  badgeHold: number;
  /** Pixel size of one dither cell in the bars. */
  ditherCell: number;
  /** Pixels of solid colour at a bar's leading edge. */
  ditherCap: number;
  /** How fast the dither thins towards the tail (1 = linear, higher = sooner). */
  ditherFalloff: number;
  /** How dense the dither still is at the very tail (0–1). */
  ditherTail: number;
  /** How much the colour itself fades towards the tail (0 = none, 1 = to clear). */
  ditherFade: number;
  /** How far a hovered activity square breaks apart (16 = solid, 0 = gone). */
  ditherHover: number;
  /** How bright the leading edge blooms while a bar first grows in (0 = off). */
  ditherGlow: number;
  fadeIn: number;
  fadeOut: number;
  blur: number;
};

export const CONTRIBUTORS_TRANSITIONS: ContributorsTransitions = {
  reorder: { type: "spring", visualDuration: 0.55, bounce: 0.15 },
  bars: { type: "spring", visualDuration: 0.6, bounce: 0.08 },
  expand: { type: "spring", visualDuration: 0.35, bounce: 0.1 },
  flight: { type: "spring", visualDuration: 0.35, bounce: 0.12 },
  pop: { type: "spring", visualDuration: 0.3, bounce: 0.4 },
  loading: 1.1,
  sheen: 1.2,
  stagger: 0.04,
  ripple: 0.006,
  compareStagger: 0.06,
  badgeHold: 2.2,
  ditherCell: 1,
  ditherCap: 10,
  ditherFalloff: 0.6,
  ditherTail: 0.3,
  ditherFade: 0.53,
  ditherHover: 10,
  ditherGlow: 0.3,
  fadeIn: 0.24,
  fadeOut: 0.12,
  blur: 6,
};

const MotionConfig = createContext<ContributorsTransitions>(CONTRIBUTORS_TRANSITIONS);
const useContribMotion = () => useContext(MotionConfig);
/** How wide the card is here, and whether that's narrow. */
const Room = createContext(420);
const useRoomInside = () => {
  const room = useContext(Room);
  return { tight: room < 380, inner: room - INSET * 2 - 24, barW: Math.round(BAR_W - Math.max(0, W - room) * 0.42) };
};

export type ContributorsProps = {
  /** Demo hook: change this number to reload the current repository (shows the loading state). */
  reload?: number;
  transitions?: Partial<ContributorsTransitions>;
  className?: string;
};

const FONT = "font-[family-name:var(--font-inter)]";
const FOCUS = "outline-none focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]";
const EASE_OUT = [0.32, 0.72, 0, 1] as const;

/* ─── Geometry ──────────────────────────────────────────────────────────── */

// 420 × 438 in every state, and narrower where there's less room.
const W = 420;
const HEAD = 52;
const INSET = 6;
const TABS_H = 50;
const ROW = 46;
const LIST_H = ROW * 6 + 8;
const CARD_H = TABS_H + LIST_H + 2;
const FOOT = 52;
const H = HEAD + CARD_H + FOOT;
const BAR_W = 84;
const REPO_CARD = 150;

/* ─── Data ──────────────────────────────────────────────────────────────── */

type Metric = "commits" | "prs" | "reviews" | "lines";
type Period = "7d" | "30d" | "all";
type Stats = { commits: number; prs: number; reviews: number; additions: number; deletions: number };
type Person = { id: string; name: string; handle: string; you?: boolean; hue: number; cells: boolean[]; stats: Record<Period, Stats>; heat: number[] };
type Repo = { id: string; name: string; desc: string; lang: string; langColor: string; stars: number; seed: number; hue: number };

const REPOS: Repo[] = [
  { id: "orbit", name: "acme/orbit", desc: "Realtime sync engine for local-first apps", lang: "TypeScript", langColor: "#3178c6", stars: 12400, seed: 1, hue: 250 },
  { id: "nebula", name: "acme/nebula", desc: "GPU-accelerated charts for the web", lang: "Rust", langColor: "#dea584", stars: 4820, seed: 2, hue: 290 },
  { id: "atlas", name: "acme/atlas", desc: "Design tokens and themes, everywhere", lang: "TypeScript", langColor: "#3178c6", stars: 2310, seed: 3, hue: 160 },
  { id: "pulse", name: "acme/pulse", desc: "Uptime checks with a tiny footprint", lang: "Go", langColor: "#00add8", stars: 980, seed: 4, hue: 22 },
  { id: "relay", name: "acme/relay", desc: "Typed webhooks with retries built in", lang: "Python", langColor: "#3572a5", stars: 640, seed: 5, hue: 200 },
  { id: "lumen", name: "acme/lumen", desc: "Tiny CSS for calm interfaces", lang: "CSS", langColor: "#663399", stars: 410, seed: 6, hue: 330 },
];

const METRICS: { id: Metric; label: string }[] = [
  { id: "commits", label: "Commits" },
  { id: "prs", label: "PRs" },
  { id: "reviews", label: "Reviews" },
  { id: "lines", label: "Lines" },
];
const PERIODS: { id: Period; label: string; long: string }[] = [
  { id: "7d", label: "7d", long: "the last 7 days" },
  { id: "30d", label: "30d", long: "the last 30 days" },
  { id: "all", label: "All", long: "all time" },
];
const WEEKS = 27;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ROSTER: [string, string][] = [
  ["Maya Chen", "mayac"],
  ["Leo Park", "leop"],
  ["Sara Okafor", "sokafor"],
  ["Jonas Weber", "jweber"],
  ["Priya Nair", "priyan"],
  ["Tomás Ruiz", "truiz"],
  ["Hana Sato", "hsato"],
  ["Alex Rivera", "arivera"],
  ["Elif Kaya", "ekaya"],
  ["Ben Adler", "badler"],
];

/** A repository's contributors: the same people, with different weights per repo. */
function buildPeople(seed: number): Person[] {
  return ROSTER.map(([name, handle], i) => {
    const look = rng(i * 7919 + 13); // avatar and colour stay the same across repos
    const r = rng(i * 7919 + 13 + seed * 104729);
    const code = 0.2 + r() * 0.8;
    const prs = 0.2 + r() * 0.8;
    const rev = 0.15 + r() * 0.85;
    const period = (k: number): Stats => {
      const n = () => 0.55 + r() * 0.9;
      const commits = Math.round(code * 900 * k * n()) + 1;
      const additions = Math.round(commits * (40 + r() * 90));
      return {
        commits,
        prs: Math.max(1, Math.round(prs * 140 * k * n())),
        reviews: Math.max(0, Math.round(rev * 320 * k * n())),
        additions,
        deletions: Math.round(additions * (0.15 + r() * 0.5)),
      };
    };
    const cells = Array.from({ length: 15 }, () => look() > 0.5);
    const hue = Math.round(look() * 360);
    const heat = Array.from({ length: WEEKS * 7 }, (_, j) => {
      const weekend = j % 7 >= 5;
      const v = r() * code * (weekend ? 0.4 : 1.2);
      return v < 0.25 ? 0 : Math.min(4, Math.ceil(v * 4));
    });
    return { id: handle, name, handle, you: handle === "arivera", hue, cells, stats: { "7d": period(0.07), "30d": period(0.28), all: period(1) }, heat };
  });
}
const PEOPLE_BY_REPO = new Map(REPOS.map((r) => [r.id, buildPeople(r.seed)]));

const valueOf = (p: Person, metric: Metric, period: Period) => {
  const s = p.stats[period];
  return metric === "lines" ? s.additions + s.deletions : s[metric];
};
const rankAll = (people: Person[], metric: Metric, period: Period) => [...people].sort((a, b) => valueOf(b, metric, period) - valueOf(a, metric, period));
const compact = { notation: "compact", maximumFractionDigits: 1 } as const;
const fmt = (n: number) => new Intl.NumberFormat("en", n >= 10000 ? compact : {}).format(n);
const MEDAL = ["#d9a520", "#a3a8b0", "#b8794a"];
const hueOf = (p: Person) => `hsl(${p.hue} 55% 52%)`;

/* ─── Shared-element flights ────────────────────────────────────────────── */

type Rect = { x: number; y: number; w: number; h: number };
type Flight = {
  n: number;
  kind: "repo" | "person";
  dir: "open" | "close";
  id: string;
  from: Record<string, Rect>;
  to: Record<string, Rect> | null;
};
const PERSON_PARTS = ["avatar", "name", "handle"] as const;

function rel(el: Element | null | undefined, root: Element | null): Rect | null {
  if (!el || !root) return null;
  const r = el.getBoundingClientRect();
  const o = root.getBoundingClientRect();
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
}
function measure(root: HTMLElement | null, scope: string, parts: readonly string[]) {
  const out: Record<string, Rect> = {};
  for (const p of parts) {
    const r = rel(root?.querySelector(`${scope} [data-part="${p}"]`), root);
    if (r) out[p] = r;
  }
  return out;
}

/* ─── The card ──────────────────────────────────────────────────────────── */

type View = "repos" | "loading" | "ranking" | "detail" | "picking" | "compare";

export function Contributors({ reload = 0, transitions, className }: ContributorsProps) {
  const reduce = useReduceMotion();
  const m = useMemo(() => ({ ...CONTRIBUTORS_TRANSITIONS, ...transitions }), [transitions]);

  const [view, setView] = useState<View>("repos");
  const [repo, setRepo] = useState<Repo>(REPOS[0]);
  const [metric, setMetric] = useState<Metric>("commits");
  const [period, setPeriod] = useState<Period>("30d");
  const [moved, setMoved] = useState<Record<string, number>>({});
  const [detail, setDetail] = useState<{ id: string; top: number } | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [announce, setAnnounce] = useState("");
  const root = useRef<HTMLElement>(null);
  const room = useRoom(root, W);
  const tight = room < 380;
  const tiny = room < 280;
  const card = useRef<HTMLDivElement>(null);
  const timers = useRef<number[]>([]);
  const flights = useRef(0);

  const people = PEOPLE_BY_REPO.get(repo.id)!;
  const ranked = rankAll(people, metric, period);
  const top = valueOf(ranked[0], metric, period);
  const you = ranked.findIndex((p) => p.you);
  const find = (id: string) => people.find((p) => p.id === id)!;

  const later = (fn: () => void, s: number) => timers.current.push(window.setTimeout(fn, s * 1000));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const fly = (f: Omit<Flight, "n" | "to">) => {
    if (reduce) return;
    flights.current += 1;
    setFlight({ ...f, n: flights.current, to: null });
  };
  /** Once the destination is on screen, measure it so the flight knows where to land. */
  const onMeasure = () => {
    if (!flight || flight.to) return;
    const r = root.current;
    let to: Record<string, Rect> = {};
    if (flight.kind === "repo") {
      const target = rel(flight.dir === "open" ? r?.querySelector('[data-part="repo-title"]') : r?.querySelector(`[data-repo-name="${flight.id}"]`), r);
      if (target) to = { title: target };
    } else {
      to = measure(r, flight.dir === "open" ? "[data-detail]" : `[data-row="${flight.id}"]`, PERSON_PARTS);
    }
    setFlight({ ...flight, to });
  };

  /* repos */
  const load = (first = false) => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setView("loading");
    setMoved({});
    setAnnounce(first ? "" : "Loading contributors…");
    later(() => {
      setView("ranking");
      setAnnounce(`Contributors ranked by ${metric} over ${PERIODS.find((x) => x.id === period)!.long}.`);
    }, m.loading);
  };
  const chooseRepo = (r: Repo, nameEl: HTMLElement) => {
    cue("navigate");
    const from = rel(nameEl, root.current);
    if (from) fly({ kind: "repo", dir: "open", id: r.id, from: { title: from } });
    setRepo(r);
    setAnnounce(`Loading contributors to ${r.name}…`);
    load();
  };
  const backToRepos = () => {
    cue("navigate", { direction: "back" });
    const from = rel(root.current?.querySelector('[data-part="repo-title"]'), root.current);
    if (from) fly({ kind: "repo", dir: "close", id: repo.id, from: { title: from } });
    timers.current.forEach(clearTimeout);
    setView("repos");
    setDetail(null);
    setPicked([]);
    setAnnounce("Choose a repository.");
  };
  const firstReload = useRef(reload);
  useEffect(() => {
    if (reload === firstReload.current) return;
    const id = window.setTimeout(() => load(), 0);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reloads on the signal only
  }, [reload]);

  /* re-sorting: remember who moved, and by how much */
  const resort = (nextMetric: Metric, nextPeriod: Period) => {
    cue("select");
    const before = new Map(ranked.map((p, i) => [p.id, i]));
    const after = rankAll(people, nextMetric, nextPeriod);
    const delta: Record<string, number> = {};
    after.forEach((p, i) => {
      const d = (before.get(p.id) ?? i) - i;
      if (d) delta[p.id] = d;
    });
    setMetric(nextMetric);
    setPeriod(nextPeriod);
    setMoved(delta);
    later(() => setMoved({}), m.badgeHold);
    setAnnounce(`Ranked by ${METRICS.find((x) => x.id === nextMetric)!.label.toLowerCase()} over ${PERIODS.find((x) => x.id === nextPeriod)!.long}. ${after[0].name} is first.`);
  };

  /* detail */
  const openDetail = (id: string, el: HTMLElement) => {
    cue("open");
    const c = card.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    fly({ kind: "person", dir: "open", id, from: measure(root.current, `[data-row="${id}"]`, PERSON_PARTS) });
    setDetail({ id, top: c ? r.top - c.top : TABS_H });
    setView("detail");
    setAnnounce(`${find(id).name}, number ${ranked.findIndex((p) => p.id === id) + 1} in ${metric}.`);
  };
  const closeDetail = () => {
    cue("close");
    const id = detail?.id;
    if (id) fly({ kind: "person", dir: "close", id, from: measure(root.current, "[data-detail]", PERSON_PARTS) });
    setView("ranking");
    setAnnounce("Back to the ranking.");
    requestAnimationFrame(() => card.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus({ preventScroll: true }));
  };

  /* compare */
  const togglePick = (id: string) => {
    cue("toggle");
    const next = picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id].slice(-2);
    setPicked(next);
    if (next.length === 2)
      later(() => {
        setView("compare");
        setAnnounce(`Comparing ${find(next[0]).name} and ${find(next[1]).name}.`);
      }, 0.28);
  };
  const startCompare = (withId?: string) => {
    cue("open", { emphasis: "subtle" });
    const me = people.find((p) => p.you)!.id;
    if (withId && withId !== me) {
      setPicked([withId, me]);
      setView("compare");
      setAnnounce(`Comparing ${find(withId).name} and you.`);
      return;
    }
    setPicked([]);
    setView("picking");
    setAnnounce("Pick two contributors to compare.");
  };

  const [ready, setReady] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const pair = picked.map(find);
  const inRepo = view !== "repos";
  const listOn = view === "ranking" || view === "picking" || view === "loading" || view === "detail";
  const flyingRepo = flight?.kind === "repo";
  const flyingPerson = flight?.kind === "person" ? flight.id : null;
  const hTrans = reduce || !ready ? { duration: 0 } : m.flight;

  return (
    <MotionConfig.Provider value={m}>
      <Room.Provider value={room}>
      <section
        ref={root}
        aria-label={inRepo ? `Contributors to ${repo.name}` : "Repositories"}
        className={cn(sleek, FONT, "relative select-none [-webkit-touch-callout:none]", className)}
        style={{ width: room, height: H, opacity: ready ? 1 : 0 }}
      >
        <span className="sr-only" aria-live="polite">
          {announce}
        </span>
        {flight && !flight.to && <Measurer onMeasure={onMeasure} />}

        <div className="absolute inset-0 overflow-hidden rounded-[18px] bg-[var(--sk-tray)]" style={{ boxShadow: "var(--sk-tray-edge)" }}>
          {/* header */}
          <div className="absolute inset-x-0 top-0" style={{ height: HEAD }}>
            <AnimatePresence initial={false}>
              {inRepo && (
                <Button
                  key="back"
                  aria-label="Back to repositories"
                  onClick={backToRepos}
                  className={cn(
                    "absolute top-3 left-2.5 grid size-7 cursor-pointer place-items-center rounded-[8px] text-[var(--sk-muted)] hover:bg-[var(--sk-active)] hover:text-[var(--sk-ink)]",
                    FOCUS,
                  )}
                  render={<motion.button initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -4 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -4 }} transition={m.pop} />}
                >
                  <PiCaretLeftBold className="size-[14px]" aria-hidden />
                </Button>
              )}
            </AnimatePresence>
            <motion.span className="absolute top-[17px] text-[var(--sk-ink)]" initial={false} animate={{ left: inRepo ? 44 : 16, opacity: inRepo && tiny ? 0 : 1 }} transition={hTrans}>
              <PiGithubLogoFill className="size-[18px]" aria-hidden />
            </motion.span>
            {/* "Repositories" while choosing */}
            <motion.span
              aria-hidden={inRepo || undefined}
              className="absolute top-4 left-[42px] text-[15px] leading-5 font-medium whitespace-nowrap text-[var(--sk-ink)]"
              initial={false}
              animate={{ opacity: inRepo ? 0 : 1, x: inRepo ? -6 : 0 }}
              transition={{ duration: inRepo ? 0.12 : 0.22, delay: inRepo ? 0 : 0.18 }}
            >
              Repositories
            </motion.span>
            {/* the chosen repository: its name lands here */}
            <span className={cn("absolute top-4 flex items-center gap-1.5 text-[15px] leading-5 whitespace-nowrap", tiny ? "left-[42px]" : "left-[70px]")} aria-hidden={!inRepo || undefined}>
              <span data-part="repo-title" className="font-medium text-[var(--sk-ink)]" style={{ visibility: inRepo && !flyingRepo ? "visible" : "hidden" }}>
                {repo.name}
              </span>
              <motion.span className="text-[var(--sk-muted)]" initial={false} animate={{ opacity: inRepo ? 1 : 0 }} transition={{ duration: 0.2, delay: inRepo ? 0.3 : 0 }}>
                {tight ? null : "· Contributors"}
              </motion.span>
            </span>
            <motion.span
              className="absolute top-3 right-3"
              initial={false}
              animate={{ opacity: inRepo ? 1 : 0, x: inRepo ? 0 : 8 }}
              transition={{ duration: 0.2, delay: inRepo ? 0.2 : 0 }}
              style={{ pointerEvents: inRepo ? "auto" : "none" }}
            >
              <Segmented
                label="Period"
                small
                value={period}
                options={PERIODS}
                disabled={!inRepo || view === "loading" || view === "compare"}
                onChange={(p) => resort(metric, p as Period)}
                id="period"
              />
            </motion.span>
          </div>

          {/* the card */}
          <div
            ref={card}
            className="absolute overflow-hidden rounded-[14px] bg-[var(--sk-card)]"
            style={{ left: INSET, top: HEAD, width: room - INSET * 2, height: CARD_H, boxShadow: "0 0 0 1px var(--sk-border), var(--sk-shadow)" }}
          >
            <AnimatePresence initial={false} mode="popLayout">
              {view === "repos" ? (
                <motion.div
                  key="repos"
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: m.fadeIn, ease: EASE_OUT } }}
                  exit={{ opacity: 0, transition: { duration: m.fadeOut, ease: EASE_OUT } }}
                >
                  <RepoList onChoose={chooseRepo} hidden={flyingRepo ? flight!.id : null} reduce={reduce} />
                </motion.div>
              ) : listOn ? (
                <motion.div
                  key="list"
                  className="absolute inset-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: m.fadeIn, ease: EASE_OUT } }}
                  exit={{ opacity: 0, x: -24, transition: { duration: m.fadeOut, ease: EASE_OUT } }}
                >
                  <div className="absolute inset-x-0 top-0 px-2 pt-2" style={{ height: TABS_H }}>
                    <Segmented label="Rank by" value={metric} options={METRICS} disabled={view === "loading"} onChange={(x) => resort(x as Metric, period)} id="metric" />
                  </div>
                  <div ref={view === "loading" ? undefined : attachScrollFade} className="absolute inset-x-0 bottom-0 overflow-y-auto px-1 pb-1 [scrollbar-width:none]" style={{ top: TABS_H, height: LIST_H }}>
                    {view === "loading" ? (
                      <Skeleton />
                    ) : (
                      <ol aria-label={`Ranked by ${metric}`} className="relative">
                        {ranked.map((p, i) => (
                          <Row
                            key={p.id}
                            person={p}
                            rank={i + 1}
                            index={i}
                            metric={metric}
                            period={period}
                            top={top}
                            moved={moved[p.id] ?? 0}
                            picking={view === "picking"}
                            picked={picked.includes(p.id)}
                            hideShared={flyingPerson === p.id}
                            onOpen={(el) => openDetail(p.id, el)}
                            onPick={() => togglePick(p.id)}
                            reduce={reduce}
                          />
                        ))}
                      </ol>
                    )}
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="compare"
                  className="absolute inset-0"
                  initial={{ opacity: 0, x: 24 }}
                  animate={{ opacity: 1, x: 0, transition: { duration: m.fadeIn, ease: EASE_OUT } }}
                  exit={{ opacity: 0, x: 24, transition: { duration: m.fadeOut, ease: EASE_OUT } }}
                >
                  {pair.length === 2 && <Compare a={pair[0]} b={pair[1]} period={period} reduce={reduce} />}
                </motion.div>
              )}
            </AnimatePresence>

            {/* the detail view grows out of the tapped row */}
            <AnimatePresence>
              {view === "detail" && detail && (
                <Detail
                  key={detail.id}
                  person={find(detail.id)}
                  from={detail.top}
                  rank={ranked.findIndex((p) => p.id === detail.id) + 1}
                  metric={metric}
                  period={period}
                  hideShared={flight?.kind === "person" && flight.dir === "open"}
                  onBack={closeDetail}
                  reduce={reduce}
                />
              )}
            </AnimatePresence>
          </div>

          {/* footer */}
          <div className="absolute inset-x-0 flex items-center justify-between gap-3 pr-3 pl-5" style={{ top: HEAD + CARD_H, height: FOOT }}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={view === "detail" ? `d-${detail?.id}` : view}
                className="flex min-w-0 items-center gap-1.5 text-[13px] whitespace-nowrap text-[var(--sk-muted)]"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: EASE_OUT }}
              >
                {view === "repos" && (
                  <>
                    <span className="text-[var(--sk-ink)]">{REPOS.length}</span> {tight ? "repositories" : "repositories · pick one to rank its contributors"}
                  </>
                )}
                {view === "loading" && <span className="h-2.5 w-36 animate-pulse rounded-full bg-[var(--sk-active)]" />}
                {view === "ranking" && (
                  <>
                    You&rsquo;re
                    <span className="text-[var(--sk-ink)] tabular-nums">
                      #<NumberFlow value={you + 1} animated={!reduce} />
                    </span>
                    {tiny ? null : (
                      <>
                        · <NumberFlow value={valueOf(ranked[you], metric, period)} format={metric === "lines" ? compact : undefined} animated={!reduce} /> {metric === "lines" ? "lines" : metric}
                      </>
                    )}
                  </>
                )}
                {view === "picking" && (
                  <>
                    {tight ? "Pick two ·" : "Pick two to compare ·"}
                    <span className="text-[var(--sk-ink)] tabular-nums">
                      <NumberFlow value={picked.length} animated={!reduce} />
                      /2
                    </span>
                  </>
                )}
                {view === "detail" && detail && (
                  <>
                    <span className="text-[var(--sk-ink)]">#{ranked.findIndex((p) => p.id === detail.id) + 1}</span> of {people.length}
                    {tiny ? null : ` in ${metric}`}
                  </>
                )}
                {view === "compare" && pair.length === 2 && <Verdict a={pair[0]} b={pair[1]} period={period} />}
              </motion.span>
            </AnimatePresence>
            <span className="flex shrink-0 items-center gap-2">
              {view === "ranking" && (
                <FootButton onClick={() => startCompare()} icon={<PiArrowsLeftRightBold className="size-[13px] text-[var(--sk-icon)]" aria-hidden />}>
                  Compare
                </FootButton>
              )}
              {view === "picking" && <FootButton onClick={() => { cue("close", { emphasis: "subtle" }); setView("ranking"); }}>Cancel</FootButton>}
              {view === "detail" && detail && !find(detail.id).you && (
                <FootButton onClick={() => startCompare(detail.id)} icon={<PiArrowsLeftRightBold className="size-[13px] text-[var(--sk-icon)]" aria-hidden />}>
                  {tight ? "Compare" : "Compare with you"}
                </FootButton>
              )}
              {view === "compare" && (
                <FootButton
                  onClick={() => {
                    setPicked([]);
                    setView("ranking");
                    setAnnounce("Back to the ranking.");
                  }}
                >
                  Done
                </FootButton>
              )}
            </span>
          </div>
        </div>

        {/* shared elements in flight, above everything */}
        {flight?.to && <FlightLayer flight={flight} person={flight.kind === "person" ? find(flight.id) : null} title={repo.name} onDone={() => setFlight((f) => (f?.n === flight.n ? null : f))} />}
      </section>
      </Room.Provider>
    </MotionConfig.Provider>
  );
}

/** Runs once the DOM it waits for is committed, before paint. */
function Measurer({ onMeasure }: { onMeasure: () => void }) {
  const cb = useRef(onMeasure);
  useLayoutEffect(() => {
    cb.current = onMeasure;
  });
  useLayoutEffect(() => {
    cb.current();
  }, []);
  return null;
}

function FlightLayer({ flight, person, title, onDone }: { flight: Flight; person: Person | null; title: string; onDone: () => void }) {
  const m = useContribMotion();
  const parts = flight.kind === "repo" ? ["title"] : [...PERSON_PARTS];
  const open = flight.dir === "open";
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-40">
      {parts.map((part, i) => {
        const from = flight.from[part];
        const to = flight.to?.[part];
        if (!from || !to) return null;
        const scale = to.w ? from.w / to.w : 1;
        let body: ReactNode = null;
        if (part === "title") {
          body = <span className={cn("block text-[15px] leading-5 whitespace-nowrap text-[var(--sk-ink)]", open ? "font-medium" : "text-[14.5px]")}>{title}</span>;
        } else if (person && part === "avatar") {
          body = <Identicon person={person} size={to.w} />;
        } else if (person && part === "name") {
          body = <span className={cn("block whitespace-nowrap text-[var(--sk-ink)]", open ? "text-[15px] leading-5 font-medium" : "text-[14px] leading-[18px]")}>{person.name}</span>;
        } else if (person && part === "handle") {
          body = <span className={cn("block whitespace-nowrap text-[var(--sk-muted)]", open ? "text-[12.5px] leading-4" : "text-[12px] leading-4")}>@{person.handle}</span>;
        }
        return (
          <motion.span
            key={part}
            className="absolute top-0 left-0 block"
            style={{ originX: 0, originY: 0 }}
            initial={{ x: from.x, y: from.y, scale }}
            animate={{ x: to.x, y: to.y, scale: 1 }}
            transition={m.flight}
            onAnimationComplete={i === 0 ? onDone : undefined}
          >
            {body}
          </motion.span>
        );
      })}
    </div>
  );
}

function attachScrollFade(element: HTMLElement | null) {
  if (!element) return;

  const updateFade = () => {
    const remaining = element.scrollHeight - element.clientHeight - element.scrollTop;
    const top = Math.min(24, Math.max(0, element.scrollTop));
    const bottom = Math.min(24, Math.max(0, remaining));
    element.style.maskImage = `linear-gradient(to bottom, transparent, black ${top}px, black calc(100% - ${bottom}px), transparent)`;
  };

  updateFade();
  element.addEventListener("scroll", updateFade, { passive: true });
  const observer = new ResizeObserver(updateFade);
  observer.observe(element);
  for (const child of element.children) observer.observe(child);
  return () => {
    element.removeEventListener("scroll", updateFade);
    observer.disconnect();
    element.style.removeProperty("mask-image");
  };
}

/* ─── Repositories ──────────────────────────────────────────────────────── */

function RepoList({ onChoose, hidden, reduce }: { onChoose: (r: Repo, nameEl: HTMLElement) => void; hidden: string | null; reduce: boolean }) {
  const m = useContribMotion();
  const { tight } = useRoomInside();
  return (
    <ul ref={attachScrollFade} aria-label="Repositories" className={cn("absolute inset-0 grid content-start gap-2.5 overflow-y-auto p-2.5 [scrollbar-width:none]", !tight && "grid-cols-2")}>
      {REPOS.map((r, i) => {
        const team = rankAll(PEOPLE_BY_REPO.get(r.id)!, "commits", "30d").slice(0, 3);
        return (
          <motion.li
            key={r.id}
            // opacity only: a name flying back down must find its card where it will rest
            initial={reduce ? { opacity: 0 } : { opacity: 0, filter: `blur(${m.blur}px)` }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            transition={{ duration: m.fadeIn + 0.08, ease: EASE_OUT, delay: Math.min(i, 6) * m.stagger }}
            style={{ height: REPO_CARD }}
          >
            <Button
              aria-label={`${r.name}: ${r.desc}. ${r.lang}, ${r.stars} stars`}
              onClick={(e) => onChoose(r, e.currentTarget.querySelector<HTMLElement>("[data-repo-name]")!)}
              className={cn(
                "group flex size-full cursor-pointer flex-col rounded-[12px] bg-[var(--sk-card)] p-3.5 text-left transition-[background-color,box-shadow] duration-150 hover:bg-[var(--sk-hover)]",
                FOCUS,
              )}
              style={{ boxShadow: "0 0 0 1px var(--sk-border), var(--sk-shadow)" }}
            >
              <span className="flex items-start justify-between">
                <RepoLogo repo={r} />
                <span className="flex items-center gap-1 text-[11.5px] leading-4 text-[var(--sk-muted)] tabular-nums">
                  <PiStarFill className="size-[11px]" aria-hidden />
                  {fmt(r.stars)}
                </span>
              </span>
              <span className="mt-3 flex min-w-0 flex-col gap-1">
                <span data-repo-name={r.id} className="w-fit text-[14.5px] leading-5 whitespace-nowrap text-[var(--sk-ink)]" style={{ visibility: hidden === r.id ? "hidden" : "visible" }}>
                  {r.name}
                </span>
                <span className="line-clamp-2 text-[12.5px] leading-[17px] text-[var(--sk-muted)]">{r.desc}</span>
              </span>
              <span className="mt-auto flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11.5px] leading-4 text-[var(--sk-muted)]">
                  <span className="size-2 rounded-full" style={{ background: r.langColor }} />
                  {r.lang}
                </span>
                <span className="flex -space-x-1.5" aria-hidden>
                  {team.map((p) => (
                    <span key={p.id} className="rounded-full [box-shadow:0_0_0_2px_var(--sk-card)] transition-shadow duration-150 group-hover:[box-shadow:0_0_0_2px_var(--sk-hover)]">
                      <Identicon person={p} size={18} />
                    </span>
                  ))}
                </span>
              </span>
            </Button>
          </motion.li>
        );
      })}
    </ul>
  );
}

/** A stand-in repository avatar: a soft two-tone tile with the project's initial. */
function RepoLogo({ repo }: { repo: Repo }) {
  const word = repo.name.split("/")[1];
  return (
    <span
      aria-hidden
      className="grid size-8 place-items-center rounded-[9px] text-[14px] font-semibold text-white [text-shadow:0_1px_1px_rgba(0,0,0,0.2)]"
      style={{
        background: `linear-gradient(135deg, hsl(${repo.hue} 72% 64%), hsl(${repo.hue + 35} 62% 46%))`,
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.3), inset 0 0 0 1px rgba(0,0,0,0.06)",
      }}
    >
      {word[0].toUpperCase()}
    </span>
  );
}

/* ─── Ranking ───────────────────────────────────────────────────────────── */

function Row({
  person,
  rank,
  index,
  metric,
  period,
  top,
  moved,
  picking,
  picked,
  hideShared,
  onOpen,
  onPick,
  reduce,
}: {
  person: Person;
  rank: number;
  index: number;
  metric: Metric;
  period: Period;
  top: number;
  moved: number;
  picking: boolean;
  picked: boolean;
  hideShared: boolean;
  onOpen: (el: HTMLElement) => void;
  onPick: () => void;
  reduce: boolean;
}) {
  const m = useContribMotion();
  const { tight, barW } = useRoomInside();
  const s = person.stats[period];
  const value = valueOf(person, metric, period);
  const share = top ? value / top : 0;
  const delay = Math.min(index, 8) * m.stagger;
  const vis: CSSProperties = { visibility: hideShared ? "hidden" : "visible" };
  return (
    <motion.li
      layout="position"
      transition={{ layout: reduce ? { duration: 0 } : m.reorder }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8, filter: `blur(${m.blur}px)` }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: m.fadeIn + 0.1, ease: EASE_OUT, delay } }}
      className="relative"
      style={{ height: ROW, zIndex: moved > 0 ? 2 : 1 }}
    >
      <Button
        data-row={person.id}
        role={picking ? "checkbox" : undefined}
        aria-checked={picking ? picked : undefined}
        aria-label={`${rank}. ${person.name}${person.you ? " (you)" : ""}, ${metric === "lines" ? `${fmt(s.additions)} added, ${fmt(s.deletions)} deleted` : `${value} ${metric}`}${moved ? `, ${moved > 0 ? "up" : "down"} ${Math.abs(moved)}` : ""}`}
        onClick={(e) => (picking ? onPick() : onOpen(e.currentTarget))}
        className={cn(
          "group absolute inset-0 flex cursor-pointer items-center gap-2.5 rounded-[9px] px-2.5 text-left transition-colors duration-150",
          FOCUS,
          "focus-visible:[outline-offset:-2px]",
          picked ? "bg-[var(--sk-active)]" : person.you ? "bg-[var(--sk-hover)] hover:bg-[var(--sk-active)]" : "hover:bg-[var(--sk-hover)]",
        )}
      >
        {/* rank, or a checkbox while picking */}
        <span className="relative grid size-[22px] shrink-0 place-items-center">
          <AnimatePresence mode="popLayout" initial={false}>
            {picking ? (
              <motion.span
                key="box"
                className="grid size-[18px] place-items-center rounded-full transition-colors duration-150"
                style={picked ? { background: "var(--sk-primary)", color: "var(--sk-on-primary)" } : { boxShadow: "inset 0 0 0 1.5px var(--sk-border-strong)" }}
                initial={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={m.pop}
              >
                <AnimatePresence>
                  {picked && (
                    <motion.span key="tick" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={m.pop}>
                      <PiCheckBold className="size-[10px]" aria-hidden />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.span>
            ) : (
              <motion.span
                key="rank"
                className="grid size-[22px] place-items-center rounded-full text-[12px] font-medium tabular-nums"
                style={rank <= 3 ? { background: `color-mix(in srgb, ${MEDAL[rank - 1]} 20%, transparent)`, color: `color-mix(in srgb, ${MEDAL[rank - 1]} 70%, var(--sk-ink))` } : { color: "var(--sk-muted)" }}
                initial={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.4, opacity: 0 }}
                transition={m.pop}
              >
                <NumberFlow value={rank} animated={!reduce} />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span data-part="avatar" style={vis} className="shrink-0">
          <Identicon person={person} size={28} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1.5 text-[14px] leading-[18px] text-[var(--sk-ink)]">
            <span data-part="name" style={vis} className="truncate">
              {person.name}
            </span>
            {person.you && !tight && <span className="shrink-0 rounded-[5px] bg-[var(--sk-active)] px-1.5 text-[11px] leading-4 text-[var(--sk-muted)]">you</span>}
            <AnimatePresence>
              {moved !== 0 && (
                <motion.span
                  key={`m${moved}`}
                  className="flex items-center text-[11px] leading-4 font-medium tabular-nums"
                  style={{ color: moved > 0 ? "var(--sk-ok)" : "var(--sk-warn)" }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5, y: moved > 0 ? 4 : -4 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  transition={{ ...m.pop, delay: 0.2 }}
                  aria-hidden
                >
                  {moved > 0 ? <PiCaretUpFill className="size-[10px]" /> : <PiCaretDownFill className="size-[10px]" />}
                  {Math.abs(moved)}
                </motion.span>
              )}
            </AnimatePresence>
          </span>
          <span data-part="handle" style={vis} className="w-fit max-w-full truncate text-[12px] leading-4 text-[var(--sk-muted)]">
            @{person.handle}
          </span>
        </span>
        {/* share of the leader */}
        <span aria-hidden className="relative h-1.5 shrink-0 rounded-[2px] bg-[var(--sk-active)]" style={{ width: barW }}>
          {metric === "lines" ? (
            <>
              <Bar color="var(--sk-ok)" width={(s.additions / top) * 100} track={barW} h={6} delay={delay} reduce={reduce} />
              <Bar color="var(--sk-warn)" left={(s.additions / top) * 100} width={(s.deletions / top) * 100} track={barW} h={6} delay={delay} reduce={reduce} />
            </>
          ) : (
            <Bar color={hueOf(person)} width={share * 100} track={barW} h={6} delay={delay} reduce={reduce} />
          )}
        </span>
        <span aria-hidden className={cn("shrink-0 text-right text-[13.5px] text-[var(--sk-ink)] tabular-nums", tight ? "w-10" : "w-[58px]")}>
          <NumberFlow value={value} format={value >= 10000 ? compact : undefined} animated={!reduce} />
        </span>
      </Button>
    </motion.li>
  );
}

/** Rows in outline, under a sheen that sweeps across them all at once. */
function Skeleton() {
  const { barW } = useRoomInside();
  const m = useContribMotion();
  const reduce = useReduceMotion();
  return (
    <div aria-hidden className="relative">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex items-center gap-2.5 px-2.5" style={{ height: ROW }}>
          <span className="size-[22px] rounded-full bg-[var(--sk-active)]" />
          <span className="size-7 rounded-full bg-[var(--sk-active)]" />
          <span className="flex flex-1 flex-col gap-1.5">
            <span className="h-2.5 rounded-full bg-[var(--sk-active)]" style={{ width: 80 + ((i * 37) % 60) }} />
            <span className="h-2 w-14 rounded-full bg-[var(--sk-active)]" />
          </span>
          <span className="h-1.5 rounded-[2px] bg-[var(--sk-active)]" style={{ width: barW }} />
          <span className="h-2.5 w-10 rounded-full bg-[var(--sk-active)]" />
        </div>
      ))}
      {!reduce && (
        <motion.span
          className="pointer-events-none absolute inset-y-0 w-1/3 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--sk-card)_75%,transparent),transparent)]"
          initial={{ left: "-35%" }}
          animate={{ left: "110%" }}
          transition={{ duration: m.sheen, ease: "easeInOut", repeat: Infinity }}
        />
      )}
    </div>
  );
}

/* ─── Detail ────────────────────────────────────────────────────────────── */

const CELL = 11;
const GAP = 3;

function Detail({
  person,
  from,
  rank,
  metric,
  period,
  hideShared,
  onBack,
  reduce,
}: {
  person: Person;
  from: number;
  rank: number;
  metric: Metric;
  period: Period;
  hideShared: boolean;
  onBack: () => void;
  reduce: boolean;
}) {
  const m = useContribMotion();
  const s = person.stats[period];
  const back = useRef<HTMLButtonElement>(null);
  const [tip, setTip] = useState<number | null>(null);
  const { tight, inner } = useRoomInside();
  // the latest weeks, as many as there's room for
  const weeks = Math.min(WEEKS, Math.floor((inner + GAP) / (CELL + GAP)));
  const heat = person.heat.slice((WEEKS - weeks) * 7);
  const rowClip = `inset(${from}px 4px ${CARD_H - from - ROW}px 4px round 9px)`;
  const total = heat.reduce((a, b) => a + b, 0) * 3;
  const vis: CSSProperties = { visibility: hideShared ? "hidden" : "visible" };

  const backRef = useRef(onBack);
  useEffect(() => {
    backRef.current = onBack;
  });
  useEffect(() => {
    back.current?.focus({ preventScroll: true });
  }, []);

  const tiles = [
    { label: "Commits", value: s.commits },
    { label: tight ? "PRs" : "Pull requests", value: s.prs },
    { label: "Reviews", value: s.reviews },
    { label: "Lines", value: s.additions + s.deletions },
  ];
  const day = (j: number) => {
    const d = new Date(2026, 11, 1);
    d.setDate(d.getDate() - (weeks * 7 - 1 - j));
    return d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
  };

  return (
    <InlineDialog
      data-detail
      aria-label={`${person.name}'s contributions`}
      onClose={() => backRef.current()}
      className="absolute inset-0 z-10 bg-[var(--sk-card)]"
      render={
        <motion.div
          initial={reduce ? { opacity: 0 } : { clipPath: rowClip }}
          animate={reduce ? { opacity: 1 } : { clipPath: "inset(0px 0px 0px 0px round 14px)", opacity: 1 }}
          // closing: shrink back into the row while fading, so the row shows through as it lands
          exit={reduce ? { opacity: 0 } : { clipPath: rowClip, opacity: 0, transition: { clipPath: m.expand, opacity: { duration: 0.34, ease: "easeIn" } } }}
          transition={m.expand}
        />
      }
    >
      {/* the parts shared with the row: they fly, so they leave at once */}
      <div className="absolute inset-x-0 top-0 flex items-center gap-3 px-3" style={{ height: 60 }}>
        <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1, transition: { delay: reduce ? 0 : 0.14 } }} exit={{ opacity: 0, transition: { duration: 0.08 } }}>
          <Button
            ref={back}
            aria-label="Back to the ranking"
            onClick={onBack}
            className={cn("grid size-7 cursor-pointer place-items-center rounded-[8px] text-[var(--sk-muted)] hover:bg-[var(--sk-active)] hover:text-[var(--sk-ink)]", FOCUS)}
          >
            <PiCaretLeftBold className="size-[14px]" aria-hidden />
          </Button>
        </motion.span>
        <motion.span data-part="avatar" className="shrink-0" style={vis} exit={{ opacity: 0, transition: { duration: 0 } }}>
          <Identicon person={person} size={36} />
        </motion.span>
        <span className="flex min-w-0 flex-1 flex-col">
          <motion.span data-part="name" className="w-fit max-w-full truncate text-[15px] leading-5 font-medium text-[var(--sk-ink)]" style={vis} exit={{ opacity: 0, transition: { duration: 0 } }}>
            {person.name}
          </motion.span>
          <motion.span data-part="handle" className="w-fit text-[12.5px] leading-4 text-[var(--sk-muted)]" style={vis} exit={{ opacity: 0, transition: { duration: 0 } }}>
            @{person.handle}
          </motion.span>
        </span>
        <motion.span
          className="shrink-0 rounded-[6px] px-2 py-0.5 text-[12.5px] whitespace-nowrap tabular-nums"
          style={rank <= 3 ? { background: `color-mix(in srgb, ${MEDAL[rank - 1]} 20%, transparent)`, color: `color-mix(in srgb, ${MEDAL[rank - 1]} 70%, var(--sk-ink))` } : { background: "var(--sk-active)", color: "var(--sk-muted)" }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1, transition: { ...m.pop, delay: reduce ? 0 : 0.2 } }}
          exit={{ opacity: 0, transition: { duration: 0.08 } }}
        >
          #{rank}
          {tight ? null : ` in ${metric}`}
        </motion.span>
      </div>

      <motion.div
        className="absolute inset-x-0 bottom-0"
        style={{ top: 60 }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, transition: { duration: m.fadeIn, delay: reduce ? 0 : 0.12 } }}
        exit={{ opacity: 0, transition: { duration: 0.14 } }}
      >
        {/* stats, counting up */}
        <div className={cn("absolute inset-x-3 top-0 grid grid-cols-4", tight ? "gap-1.5" : "gap-2")}>
          {tiles.map((t, i) => (
            <motion.div
              key={t.label}
              className={cn("flex min-w-0 flex-col gap-0.5 rounded-[10px] bg-[var(--sk-sunken)] py-2 [box-shadow:inset_0_0_0_1px_var(--sk-border)]", tight ? "px-1.5" : "px-2.5")}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: m.fadeIn, ease: EASE_OUT, delay: reduce ? 0 : 0.16 + i * 0.04 }}
            >
              <span className="text-[11px] leading-[14px] text-[var(--sk-muted)]">{t.label}</span>
              <CountUp value={t.value} delay={0.2 + i * 0.04} reduce={reduce} />
            </motion.div>
          ))}
        </div>

        {/* activity grid, rippling in along the diagonal */}
        <div className="absolute inset-x-3" style={{ top: 68 }}>
          <div className="flex items-center justify-between text-[12px] text-[var(--sk-muted)]">
            <span>Last {weeks} weeks</span>
            <span className="tabular-nums">{total} contributions</span>
          </div>
          <div className="relative mt-2 grid w-fit grid-flow-col" style={{ gridTemplateRows: `repeat(7, ${CELL}px)`, gap: GAP }} aria-hidden onMouseLeave={() => setTip(null)}>
            {heat.map((v, j) => {
              const w = Math.floor(j / 7);
              const dd = j % 7;
              return (
                <motion.span
                  key={j}
                  className="rounded-[3px]"
                  style={{ width: CELL, height: CELL, background: heatColor(v), visibility: tip === j ? "hidden" : "visible" }}
                  initial={reduce ? false : { opacity: 0, scale: 0.3 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ ...m.pop, delay: 0.18 + (w + dd) * m.ripple * 3 }}
                  onMouseEnter={() => setTip(j)}
                />
              );
            })}
            {tip !== null && <HeatHover key={tip} j={tip} color={heatColor(heat[tip])} reduce={reduce} />}
            <AnimatePresence>
              {tip !== null && (
                <motion.span
                  key="tip"
                  className="pointer-events-none absolute z-10 rounded-[7px] bg-[var(--sk-primary)] px-2 py-1 text-[11.5px] whitespace-nowrap text-[var(--sk-on-primary)]"
                  style={{
                    bottom: `calc(100% - ${(tip % 7) * (CELL + GAP)}px + 6px)`,
                    left: Math.floor(tip / 7) * (CELL + GAP) + CELL / 2,
                    // edge columns anchor the tooltip to their outer side so it never leaves the card
                    translateX: Math.floor(tip / 7) < 6 ? `-${CELL / 2 + 2}px` : Math.floor(tip / 7) > weeks - 10 ? `calc(-100% + ${CELL / 2 + 2}px)` : "-50%",
                  }}
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.08 } }}
                  transition={{ duration: 0.12 }}
                >
                  {heat[tip] * 3} contributions · {day(tip)}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-[var(--sk-muted)]">
            Less
            {[0, 1, 2, 3, 4].map((v) => (
              <span key={v} className="size-[9px] rounded-[2px]" style={{ background: heatColor(v) }} />
            ))}
            More
          </div>
        </div>

        {/* lines added and deleted */}
        <div className="absolute inset-x-3" style={{ top: 230 }}>
          <div className="flex items-center justify-between text-[12px] tabular-nums">
            <span className="text-[var(--sk-ok)]">+{fmt(s.additions)} added</span>
            <span className="text-[var(--sk-warn)]">−{fmt(s.deletions)} deleted</span>
          </div>
          <div className="relative mt-1.5 h-1.5 rounded-[2px] bg-[var(--sk-active)]" aria-hidden>
            <Bar color="var(--sk-ok)" width={(s.additions / (s.additions + s.deletions)) * 100} track={inner} h={6} delay={0.25} reduce={reduce} />
            <Bar color="var(--sk-warn)" left={(s.additions / (s.additions + s.deletions)) * 100} width={(s.deletions / (s.additions + s.deletions)) * 100} track={inner} h={6} delay={0.25} reduce={reduce} />
          </div>
        </div>
      </motion.div>
    </InlineDialog>
  );
}

function CountUp({ value, delay, reduce }: { value: number; delay: number; reduce: boolean }) {
  const { tight } = useRoomInside();
  const [shown, setShown] = useState(reduce ? value : 0);
  useEffect(() => {
    if (reduce) return;
    const id = window.setTimeout(() => setShown(value), delay * 1000);
    return () => clearTimeout(id);
  }, [value, delay, reduce]);
  return (
    <span className={cn("leading-[22px] font-medium text-[var(--sk-ink)] tabular-nums", tight ? "text-[15px]" : "text-[17px]")}>
      <NumberFlow value={shown} format={value >= 10000 ? compact : undefined} animated={!reduce} />
    </span>
  );
}

/* ─── Compare ───────────────────────────────────────────────────────────── */

const LINES: { key: keyof Stats; label: string }[] = [
  { key: "commits", label: "Commits" },
  { key: "prs", label: "Pull requests" },
  { key: "reviews", label: "Reviews" },
  { key: "additions", label: "Lines added" },
  { key: "deletions", label: "Lines deleted" },
];

function Compare({ a, b, period, reduce }: { a: Person; b: Person; period: Period; reduce: boolean }) {
  const { compareStagger } = useContribMotion();
  const { tight, inner } = useRoomInside();
  const half = (inner - 2 * 52 - 8) / 2;
  const clash = { type: "spring", visualDuration: 0.42, bounce: 0.45 } as const;
  return (
    <div className="absolute inset-0" role="table" aria-label={`${a.name} compared with ${b.name}, ${PERIODS.find((p) => p.id === period)!.long}`}>
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4" style={{ height: 76 }} role="row">
        {/* a hairline joins the two sides, drawn out from the centre */}
        <motion.span
          aria-hidden
          className="absolute inset-x-16 top-1/2 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${hueOf(a)} 30%, ${hueOf(b)} 70%, transparent)`, opacity: 0.35 }}
          initial={reduce ? false : { scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.5, ease: EASE_OUT, delay: 0.3 }}
        />
        {[a, b].map((p, side) => (
          <motion.span
            key={p.id}
            role="columnheader"
            className={cn("relative flex items-center gap-2.5 bg-[var(--sk-card)]", side ? "flex-row-reverse pl-2 text-right" : "pr-2")}
            initial={reduce ? { opacity: 0 } : { opacity: 0, x: side ? 48 : -48 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ ...clash, opacity: { duration: 0.2 } }}
          >
            <Identicon person={p} size={36} />
            <span className="flex flex-col">
              <span className="text-[14.5px] leading-5 font-medium text-[var(--sk-ink)]">{tight ? p.name.split(" ")[0] : p.name}</span>
              {tight ? null : <span className="text-[12px] leading-4 text-[var(--sk-muted)]">@{p.handle}</span>}
            </span>
          </motion.span>
        ))}
        <span aria-hidden className="absolute left-1/2 -translate-x-1/2 bg-[var(--sk-card)] px-2 text-xs font-medium text-[var(--sk-muted)]">
          VS
        </span>
      </div>
      <div className="absolute inset-x-3 flex flex-col" style={{ top: 80 }}>
        {LINES.map((l, i) => {
          const va = a.stats[period][l.key];
          const vb = b.stats[period][l.key];
          const max = Math.max(va, vb, 1);
          const lead = va === vb ? 0 : va > vb ? -1 : 1;
          const delay = reduce ? 0 : 0.35 + i * compareStagger;
          return (
            <div key={l.key} role="row" className="flex flex-col justify-center" style={{ height: 48 }}>
              <span role="rowheader" className="text-center text-[11.5px] leading-4 text-[var(--sk-muted)]">
                {l.label}
              </span>
              <div className="mt-1 flex items-center gap-1">
                <span role="cell" className="w-[52px] text-left text-[13.5px] tabular-nums" style={{ color: lead === -1 ? "var(--sk-ink)" : "var(--sk-muted)", fontWeight: lead === -1 ? 500 : 400 }}>
                  {fmt(va)}
                </span>
                <span aria-hidden className="relative h-2 rounded-l-[2px] bg-[var(--sk-active)]" style={{ width: half }}>
                  <Bar color={lead === -1 ? hueOf(a) : `color-mix(in srgb, ${hueOf(a)} 45%, var(--sk-active))`} width={(va / max) * 100} anchor="right" head="left" track={half} h={8} big delay={delay} reduce={reduce} />
                </span>
                <span aria-hidden className="relative h-2 rounded-r-[2px] bg-[var(--sk-active)]" style={{ width: half }}>
                  <Bar color={lead === 1 ? hueOf(b) : `color-mix(in srgb, ${hueOf(b)} 45%, var(--sk-active))`} width={(vb / max) * 100} track={half} h={8} big delay={delay} reduce={reduce} />
                </span>
                <span role="cell" className="w-[52px] text-right text-[13.5px] tabular-nums" style={{ color: lead === 1 ? "var(--sk-ink)" : "var(--sk-muted)", fontWeight: lead === 1 ? 500 : 400 }}>
                  {fmt(vb)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Verdict({ a, b, period }: { a: Person; b: Person; period: Period }) {
  const wins = LINES.filter((l) => a.stats[period][l.key] > b.stats[period][l.key]).length;
  const leader = wins >= 3 ? a : b;
  const n = wins >= 3 ? wins : LINES.length - wins;
  return (
    <span>
      <span className="text-[var(--sk-ink)]">{leader.name.split(" ")[0]}</span> leads in {n} of {LINES.length}
    </span>
  );
}

/* ─── Parts ─────────────────────────────────────────────────────────────── */

// 4×4 Bayer thresholds: a cell is lit when its threshold falls below the local density.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const svgUrl = (w: number, h: number, body: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' viewBox='0 0 ${w} ${h}' shape-rendering='crispEdges'>${body}</svg>`)}")`;

/** One 4×4 tile at a flat density k (0–16), for tiling over small shapes. */
const TILES = Array.from({ length: 17 }, (_, k) => svgUrl(4, 4, BAYER.map((t, i) => (t < k ? `<rect x='${i % 4}' y='${Math.floor(i / 4)}' width='1' height='1'/>` : "")).join("")));

const HEAD_DENSITY = 0.78;
const ramps = new Map<string, { url: string; h: number }>();
/**
 * A dither ramp the length of the bar's track, in uniform cells: solid for `cap`
 * pixels at the head, then thinning smoothly to `tail` density at the far end.
 * The mask is pinned to the bar's leading edge, so as the bar grows the ramp
 * slides with it and the sparse tail is revealed behind.
 */
function ramp(L: number, h: number, cell: number, cap: number, falloff: number, tail: number, head: "left" | "right") {
  const key = [L, h, cell, cap, falloff, tail, head].join(":");
  const hit = ramps.get(key);
  if (hit) return hit;
  const cols = Math.ceil(L / cell);
  const rows = Math.max(1, Math.round(h / cell));
  let body = "";
  for (let r = 0; r < rows; r++) {
    let run = -1;
    const flush = (end: number) => {
      if (run < 0) return;
      const x0 = head === "right" ? L - end * cell : run * cell;
      body += `<rect x='${x0.toFixed(2)}' y='${(r * cell).toFixed(2)}' width='${((end - run) * cell).toFixed(2)}' height='${cell.toFixed(2)}'/>`;
      run = -1;
    };
    for (let c = 0; c < cols; c++) {
      const d = c * cell + cell / 2; // distance from the head
      const t = Math.min(1, Math.max(0, (d - cap) / Math.max(1, L - cap)));
      // just past the solid edge the dither starts at ~3/4 density, so it reads as a ramp at once
      const v = d <= cap ? 1 : tail + (HEAD_DENSITY - tail) * Math.pow(1 - t, falloff);
      const lit = (BAYER[(r % 4) * 4 + (c % 4)] + 0.5) / 16 < v;
      if (lit && run < 0) run = c;
      if (!lit) flush(c);
    }
    flush(cols);
  }
  const out = { url: svgUrl(L, rows * cell, body), h: rows * cell };
  ramps.set(key, out);
  return out;
}

/**
 * A dithered bar on a track of `track` px: solid at its leading edge, thinning
 * and fading towards its tail. Grows from zero the first time it shows.
 */
function Bar({
  color,
  width,
  track,
  h,
  left = 0,
  anchor = "left",
  head = "right",
  big = false,
  delay = 0,
  reduce,
}: {
  color: string;
  width: number;
  track: number;
  h: number;
  left?: number;
  anchor?: "left" | "right";
  head?: "left" | "right";
  big?: boolean;
  delay?: number;
  reduce: boolean;
}) {
  const m = useContribMotion();
  const cell = m.ditherCell * (big ? 4 / 3 : 1);
  const r = ramp(Math.round(track), h, cell, m.ditherCap, m.ditherFalloff, m.ditherTail, head);
  const mask: CSSProperties = {
    WebkitMaskImage: r.url,
    maskImage: r.url,
    WebkitMaskSize: `${Math.round(track)}px ${r.h}px`,
    maskSize: `${Math.round(track)}px ${r.h}px`,
    WebkitMaskPosition: `${head} center`,
    maskPosition: `${head} center`,
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
  };
  return (
    <motion.span
      className="absolute inset-y-0"
      style={anchor === "right" ? { right: 0 } : undefined}
      initial={reduce ? false : { width: "0%", left: anchor === "left" ? `${left}%` : undefined }}
      animate={anchor === "left" ? { width: `${width}%`, left: `${left}%` } : { width: `${width}%` }}
      transition={reduce ? { duration: 0 } : { ...m.bars, delay }}
    >
      <span
        className="absolute inset-0"
        style={{ ...mask, background: `linear-gradient(to ${head}, color-mix(in srgb, ${color} ${Math.round((1 - m.ditherFade) * 100)}%, transparent), ${color})` }}
      />
      {/* the leading edge blooms while the bar first grows in, then settles */}
      {!reduce && m.ditherGlow > 0 && (
        <motion.span
          className="pointer-events-none absolute -inset-y-[3px] w-[10px] rounded-full"
          style={{ [head]: -5, background: color, filter: "blur(4px)" }}
          initial={{ opacity: 0, scaleY: 0.6 }}
          animate={{ opacity: [0, Math.min(1, 0.9 * m.ditherGlow), 0], scaleY: [0.6, 1.2, 0.8] }}
          transition={{ duration: 1, times: [0, 0.35, 1], ease: "easeOut", delay }}
        />
      )}
      {!reduce && m.ditherGlow > 0 && (
        <motion.span
          className="pointer-events-none absolute inset-y-0 w-[2px]"
          style={{ [head]: 0, background: "#fff", mixBlendMode: "overlay" }}
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, Math.min(1, 0.8 * m.ditherGlow), 0] }}
          transition={{ duration: 1, times: [0, 0.35, 1], ease: "easeOut", delay }}
        />
      )}
    </motion.span>
  );
}

const heatColor = (v: number) => (v ? `color-mix(in srgb, var(--sk-ok) ${20 + v * 20}%, var(--sk-sunken))` : "var(--sk-active)");

/** A hovered activity square lifts and breaks apart into dither. */
function HeatHover({ j, color, reduce }: { j: number; color: string; reduce: boolean }) {
  const m = useContribMotion();
  const k = useMotionValue(16);
  const url = useTransform(k, (v) => TILES[Math.max(0, Math.min(16, Math.round(v)))]);
  useEffect(() => {
    if (reduce) return;
    const a = animate(k, m.ditherHover, { duration: 0.28, ease: "easeOut" });
    return () => a.stop();
  }, [k, m.ditherHover, reduce]);
  return (
    <motion.span
      aria-hidden
      className="pointer-events-none absolute rounded-[3px]"
      style={{
        left: Math.floor(j / 7) * (CELL + GAP),
        top: (j % 7) * (CELL + GAP),
        width: CELL,
        height: CELL,
        background: color,
        WebkitMaskImage: url,
        maskImage: url,
        WebkitMaskSize: "4px 4px",
        maskSize: "4px 4px",
      }}
      initial={{ scale: 1 }}
      animate={{ scale: reduce ? 1 : 1.2 }}
      transition={m.pop}
    />
  );
}

/** A GitHub-style generated avatar: a symmetric 5×5 pattern in the person's hue. */
function Identicon({ person, size }: { person: Person; size: number }) {
  const fg = hueOf(person);
  return (
    <span aria-hidden className="relative block shrink-0 overflow-hidden rounded-full" style={{ width: size, height: size, background: `hsl(${person.hue} 45% 92%)` }}>
      <svg viewBox="-1 -1 7 7" className="absolute inset-0 size-full">
        {person.cells.map((on, k) => {
          if (!on) return null;
          const col = Math.floor(k / 5);
          const row = k % 5;
          return (
            <g key={k} fill={fg}>
              <rect x={col} y={row} width={1.02} height={1.02} />
              {col < 2 && <rect x={4 - col} y={row} width={1.02} height={1.02} />}
            </g>
          );
        })}
      </svg>
    </span>
  );
}

function Segmented({
  id,
  label,
  value,
  options,
  onChange,
  disabled,
  small = false,
}: {
  id: string;
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (id: string) => void;
  disabled?: boolean;
  small?: boolean;
}) {
  const m = useContribMotion();
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => next && next !== value && onChange(next)}
      disabled={disabled}
      loop
      // 3px = a hairline plus 2px of air around every tab
      className={cn("flex gap-[2px] rounded-[10px] bg-[var(--sk-sunken)] p-[3px] [box-shadow:inset_0_0_0_1px_var(--sk-border)]", !small && "w-full", disabled && "opacity-60")}
    >
      {options.map((o) => {
        const on = o.id === value;
        return (
          <SegmentedControlItem
            key={o.id}
            value={o.id}
            data-opt={o.id}
            className={cn(
              "relative cursor-pointer rounded-[7px] tabular-nums transition-colors duration-200 disabled:cursor-default",
              FOCUS,
              small ? "h-[22px] px-2.5 text-[12.5px]" : "h-8 flex-1 text-[13px]",
              on ? "text-[var(--sk-ink)]" : "text-[var(--sk-muted)] hover:text-[var(--sk-ink)]",
            )}
          >
            {on && (
              <motion.span
                layoutId={`contrib-${id}`}
                className="absolute inset-0 rounded-[7px] bg-[var(--sk-card)]"
                style={{ boxShadow: "0 0 0 1px var(--sk-border), var(--sk-shadow)" }}
                transition={m.reorder}
              />
            )}
            <span className="relative">{o.label}</span>
          </SegmentedControlItem>
        );
      })}
    </SegmentedControl>
  );
}

function FootButton({ children, onClick, icon }: { children: ReactNode; onClick: () => void; icon?: ReactNode }) {
  return (
    <Button
      onClick={onClick}
      className={cn("flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] bg-[var(--sk-card)] px-3 text-[13.5px] whitespace-nowrap text-[var(--sk-ink)]", FOCUS)}
      render={<motion.button initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} whileTap={{ scale: 0.96 }} style={{ boxShadow: "0 0 0 1px var(--sk-border-strong), var(--sk-shadow)" }} />}
    >
      {icon}
      {children}
    </Button>
  );
}
