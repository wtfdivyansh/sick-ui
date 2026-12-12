"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  animate,
  motion,
  motionValue,
  useMotionValue,
  useReducedMotion,
  useTransform,
  useVelocity,
  type MotionValue,
} from "motion/react";
import { cn } from "../../../lib/utils";
import {
  Bolt,
  Clipboard,
  File,
  Folder,
  Layers,
  Search,
  Shapes,
} from "../../icons/nucleo";
import { Command, CommandInput, CommandItem, CommandList } from "@ui-sdk/react/command";
import { Button } from "@ui-sdk/react/button";

/* ------------------------------------------------------------------ */
/* Public types                                                        */
/* ------------------------------------------------------------------ */

export type SpotlightSpring = {
  type: "spring";
  visualDuration: number;
  bounce: number;
};

export type SpotlightItemKind =
  | "app"
  | "folder"
  | "file"
  | "action"
  | "clipboard";

export type SpotlightItem = {
  id: string;
  title: string;
  subtitle?: string;
  meta?: string;
  kind: SpotlightItemKind;
  href?: string;
  icon?: React.ReactNode;
  keywords?: string[];
  suggested?: boolean;
};

export type SpotlightAction = {
  id: string;
  label: string;
  kind: SpotlightItem["kind"];
  icon?: React.ReactNode;
};

export type SpotlightConfig = {
  geometry: {
    idleWidth: number;
    resultsWidth: number;
    barHeight: number;
    barPad: number;
    actionSize: number;
    actionGap: number;
    panelRadius: number;
    panelPad: number;
    /** Air above and below the chips, measured from the search text line. */
    chipGap: number;
    chipHeight: number;
    rowHeight: number;
    rowIconSize: number;
    maxRows: number;
    topOffsetVh: number;
    dockedBarMin: number;
  };
  dock: {
    delay: number;
  };
  springs: {
    widthSpring: SpotlightSpring;
    heightSpring: SpotlightSpring;
    gooSpring: SpotlightSpring;
    openSpring: SpotlightSpring;
    exitSpring: SpotlightSpring;
    rowSpring: SpotlightSpring;
    popSpring: SpotlightSpring;
    menuSpring: SpotlightSpring;
  };
  goo: {
    blur: number;
    alphaMul: number;
    alphaOff: number;
    stagger: number;
    jelly: number;
    maxSquash: number;
  };
  results: {
    heightLag: number;
    rowsDelay: number;
    rowsStagger: number;
    fadeOut: number;
  };
  text: {
    crossfade: number;
    blur: number;
  };
  exit: {
    scale: number;
    fade: number;
    blur: number;
  };
  type: {
    interval: number;
  };
  slowMo: number;
};

/* Rows read as pills: the selected/hover wash is a full-round pan. */
const ROW_RADIUS = 9999;

export const DEFAULT_CONFIG: SpotlightConfig = {
  geometry: {
    idleWidth: 640,
    resultsWidth: 620,
    barHeight: 53,
    barPad: 12,
    actionSize: 55,
    actionGap: 8,
    panelRadius: 27,
    panelPad: 12,
    chipGap: 20,
    chipHeight: 27,
    rowHeight: 48,
    rowIconSize: 38,
    maxRows: 5,
    topOffsetVh: 6,
    dockedBarMin: 200,
  },
  dock: {
    delay: 2600,
  },
  springs: {
    widthSpring: { type: "spring", visualDuration: 0.43, bounce: 0.36 },
    heightSpring: { type: "spring", visualDuration: 0.32, bounce: 0.3 },
    gooSpring: { type: "spring", visualDuration: 0.44, bounce: 0.34 },
    openSpring: { type: "spring", visualDuration: 0.36, bounce: 0.26 },
    exitSpring: { type: "spring", visualDuration: 0.45, bounce: 0.1 },
    rowSpring: { type: "spring", visualDuration: 0.36, bounce: 0.1 },
    popSpring: { type: "spring", visualDuration: 0.36, bounce: 0.08 },
    menuSpring: { type: "spring", visualDuration: 0.1, bounce: 0.1 },
  },
  goo: {
    blur: 10,
    alphaMul: 18,
    alphaOff: -7,
    stagger: 30,
    jelly: 0.00004,
    maxSquash: 0.04,
  },
  results: {
    heightLag: 24,
    rowsDelay: 80,
    rowsStagger: 16,
    fadeOut: 300,
  },
  text: {
    crossfade: 270,
    blur: 8,
  },
  exit: {
    scale: 1.2,
    fade: 800,
    blur: 48,
  },
  type: {
    interval: 55,
  },
  slowMo: 1,
};

export type SpotlightHandle = {
  open(): void;
  close(): Promise<void>;
  type(text: string): Promise<void>;
  clear(): void;
  reset(): void;
};

export type SpotlightSearchProps = {
  items: SpotlightItem[];
  actions?: SpotlightAction[];
  placeholder?: string;
  maxResults?: number;
  hotkey?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onQueryChange?: (query: string) => void;
  onSelect?: (item: SpotlightItem) => void;
  onActionSelect?: (actionId: string) => void;
  config?: Partial<SpotlightConfig>;
  className?: string;
};

/* ------------------------------------------------------------------ */
/* Defaults & helpers                                                  */
/* ------------------------------------------------------------------ */

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

const FONT_STACK =
  'ui-sans-serif, -apple-system, "SF Pro Text", "Inter", system-ui, sans-serif';

const FOCUS_RING =
  "focus-visible:[outline:2px_solid_var(--sp-focus)] focus-visible:[outline-offset:2px]";

/** Height of the search text line inside the bar. */
const SEARCH_BOX_H = 24;

/** Deepest edge fade the list can show, in px. */
const EDGE_FADE_PX = 30;

// The mask's bands are CSS vars, so the scroll handler can resize them without
// re-rendering the rows. Idle at an end = 0px band = no fade there.
const EDGE_MASK = `linear-gradient(to bottom, transparent 0, #000 var(--sp-fade-top, 0px), #000 calc(100% - var(--sp-fade-bottom, 0px)), transparent 100%)`;

// Stage tokens. Stage/focus values follow skills/DESIGN.md where the brief
// and the design reference disagree. The light pan is the white field that
// sits on the grey tray (page #f2f2f3 → tray #e8e8ea → field #ffffff), the
// same step the dark pan takes above its stage: a #e8e8ea fill matched the
// tray it was previewed on, so the panel, chips and selected row all read as
// one grey wash.
const TOKEN_CLASSES = [
  "[--sp-stage:#f2f2f3] [--sp-fill:#ffffff] [--sp-glass:rgba(255,255,255,0.86)]",
  "[--sp-chip:rgba(0,0,0,0.055)] [--sp-row-hover:rgba(0,0,0,0.045)]",
  "[--sp-selected:rgba(0,0,0,0.09)] [--sp-select:rgba(0,0,0,0.07)]",
  "[--sp-kbd:rgba(0,0,0,0.07)] [--sp-ink:#1d1d1f] [--sp-text:#3a3a3c]",
  "[--sp-muted:#6e6e73] [--sp-faint:#a1a1a6]",
  "[--sp-focus:rgba(23,23,23,0.28)]",
  "dark:[--sp-stage:#0f0f11] dark:[--sp-fill:#2a2a2c]",
  "dark:[--sp-glass:rgba(40,40,42,0.72)] dark:[--sp-chip:rgba(255,255,255,0.10)]",
  "dark:[--sp-row-hover:rgba(255,255,255,0.07)]",
  "dark:[--sp-selected:rgba(255,255,255,0.14)]",
  "dark:[--sp-select:rgba(255,255,255,0.14)]",
  "dark:[--sp-kbd:rgba(255,255,255,0.16)] dark:[--sp-ink:#f5f5f7]",
  "dark:[--sp-text:#d1d1d6] dark:[--sp-muted:#98989f]",
  "dark:[--sp-faint:#6e6e73]",
  "dark:[--sp-focus:rgba(255,255,255,0.34)]",
].join(" ");

function resolveConfig(partial?: Partial<SpotlightConfig>): SpotlightConfig {
  if (!partial) return DEFAULT_CONFIG;
  return {
    geometry: { ...DEFAULT_CONFIG.geometry, ...partial.geometry },
    dock: { ...DEFAULT_CONFIG.dock, ...partial.dock },
    springs: { ...DEFAULT_CONFIG.springs, ...partial.springs },
    goo: { ...DEFAULT_CONFIG.goo, ...partial.goo },
    results: { ...DEFAULT_CONFIG.results, ...partial.results },
    text: { ...DEFAULT_CONFIG.text, ...partial.text },
    exit: { ...DEFAULT_CONFIG.exit, ...partial.exit },
    type: { ...DEFAULT_CONFIG.type, ...partial.type },
    slowMo: partial.slowMo ?? DEFAULT_CONFIG.slowMo,
  };
}

function springTransition(spring: SpotlightSpring, slowMo: number) {
  return {
    type: "spring" as const,
    visualDuration: Math.max(0.01, spring.visualDuration * slowMo),
    bounce: spring.bounce,
  };
}

function msToSeconds(ms: number, slowMo: number) {
  return Math.max(0.01, (ms * slowMo) / 1000);
}

function delaySeconds(ms: number, slowMo: number) {
  return Math.max(0, (ms * slowMo) / 1000);
}

function initialsOf(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0] ?? "")
    .join("")
    .toLowerCase();
}

function scoreItem(item: SpotlightItem, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  const title = item.title.toLowerCase();
  if (title === q) return 100;
  if (title.startsWith(q)) return 80;
  if (initialsOf(item.title).startsWith(q)) return 70;
  const words = title.split(/[\s·/\\,_-]+/).filter(Boolean);
  if (words.some((word) => word.startsWith(q))) return 60;
  if (title.includes(q)) return 40;
  if (item.keywords?.some((keyword) => keyword.toLowerCase().includes(q))) {
    return 30;
  }
  if (item.subtitle?.toLowerCase().includes(q)) return 10;
  return 0;
}

function rankItems(items: SpotlightItem[], query: string): SpotlightItem[] {
  const q = query.trim();
  if (!q) return [];
  return items
    .map((item) => ({ item, score: scoreItem(item, query) }))
    .filter((entry) => entry.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.item.title.localeCompare(b.item.title),
    )
    .map((entry) => entry.item);
}

function useLatest<T>(value: T) {
  const ref = React.useRef(value);
  ref.current = value;
  return ref;
}

/* ------------------------------------------------------------------ */
/* Built-in icons: the free Nucleo Fill Duo set, so the palette        */
/* matches every other surface in the app.                             */
/* ------------------------------------------------------------------ */

function MagnifierIcon() {
  return <Search width={20} height={20} aria-hidden focusable="false" />;
}

function KindGlyph({ kind, size = 20 }: { kind: SpotlightItemKind; size?: number }) {
  switch (kind) {
    case "folder":
      return <Folder width={size} height={size} aria-hidden focusable="false" />;
    case "file":
      return <File width={size} height={size} aria-hidden focusable="false" />;
    case "action":
      return <Bolt width={size} height={size} aria-hidden focusable="false" />;
    case "clipboard":
      return (
        <Clipboard width={size} height={size} aria-hidden focusable="false" />
      );
    default:
      return <Shapes width={size} height={size} aria-hidden focusable="false" />;
  }
}

export const DEFAULT_ACTIONS: SpotlightAction[] = [
  { id: "apps", label: "Apps", kind: "app", icon: <Shapes size={22} /> },
  {
    id: "folders",
    label: "Folders",
    kind: "folder",
    icon: <Folder size={22} />,
  },
  {
    id: "shortcuts",
    label: "Shortcuts",
    kind: "action",
    icon: <Layers size={22} />,
  },
  {
    id: "clipboard",
    label: "Clipboard",
    kind: "clipboard",
    icon: <Clipboard size={22} />,
  },
];

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

type Phase = "idle" | "docked" | "results" | "closing";

type DiscMotion = {
  dx: MotionValue<number>;
  scale: MotionValue<number>;
  opacity: MotionValue<number>;
};

export const SpotlightSearch = React.forwardRef<
  SpotlightHandle,
  SpotlightSearchProps
>(function SpotlightSearch(
  {
    items,
    actions = DEFAULT_ACTIONS,
    placeholder = "Spotlight Search",
    maxResults = 30,
    hotkey = true,
    open: openProp,
    defaultOpen = true,
    onOpenChange,
    onQueryChange,
    onSelect,
    onActionSelect,
    config: configProp,
    className,
  },
  ref,
) {
  const config = resolveConfig(configProp);
  const { geometry, dock, springs, goo, results: resultsCfg, text, exit } =
    config;
  const slowMo = Math.max(0.01, config.slowMo);
  const typeInterval = Math.max(1, config.type.interval);

  const prefersReducedMotion = useReducedMotion() ?? false;
  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => setHydrated(true), []);
  const reducedMotion = hydrated && prefersReducedMotion;

  const uid = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gooId = `${uid}-goo`;
  const layoutId = `${uid}-layout`;

  const [present, setPresent] = React.useState<boolean>(
    () => openProp ?? defaultOpen,
  );
  const [phase, setPhase] = React.useState<Phase>("idle");
  const [query, setQuery] = React.useState("");
  const [scope, setScope] = React.useState<string | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [gooOn, setGooOn] = React.useState(true);
  const [widle, setWidle] = React.useState(geometry.idleWidth);
  const [viewportWidth, setViewportWidth] = React.useState(0);
  const [dockEpoch, setDockEpoch] = React.useState(0);
  const [pointerOnBar, setPointerOnBar] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");

  const frameRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const listRef = React.useRef<HTMLDivElement>(null);
  const restoreFocusRef = React.useRef<HTMLElement | null>(null);
  const typeGenRef = React.useRef(0);
  const closeResolversRef = React.useRef<Array<() => void>>([]);
  const geometryPrimedRef = React.useRef(false);
  const queryMountedRef = React.useRef(false);

  const presentRef = useLatest(present);
  const phaseRef = useLatest(phase);
  const queryRef = useLatest(query);
  const showResultsRef = useLatest(false);

  const onOpenChangeRef = useLatest(onOpenChange);
  const onQueryChangeRef = useLatest(onQueryChange);
  const onSelectRef = useLatest(onSelect);
  const onActionSelectRef = useLatest(onActionSelect);

  const closing = phase === "closing";
  const showResults = query.trim() !== "" || scope !== null;
  showResultsRef.current = showResults;

  const scopeAction = scope
    ? actions.find((action) => action.id === scope) ?? null
    : null;
  const suggestions = React.useMemo(
    () => items.filter((item) => item.suggested),
    [items],
  );

  const maxRows = Math.max(1, Math.round(geometry.maxRows));
  const resultLimit = Math.max(0, Math.floor(maxResults));

  const results = React.useMemo(() => {
    const activeScope = scope
      ? actions.find((action) => action.id === scope) ?? null
      : null;
    const pool = activeScope
      ? items.filter((item) => item.kind === activeScope.kind)
      : items;
    const trimmed = query.trim();
    if (!trimmed) {
      return activeScope ? pool.slice(0, resultLimit) : [];
    }
    return rankItems(pool, trimmed).slice(0, resultLimit);
  }, [items, query, scope, actions, resultLimit]);

  const resultIds = results.map((item) => item.id).join("\u0000");
  const safeActive = Math.min(
    activeIndex,
    Math.max(results.length - 1, 0),
  );
  const topResult = results[0] ?? null;
  const trimmedQuery = query.trim();
  const suffix =
    showResults &&
    trimmedQuery !== "" &&
    topResult &&
    topResult.title.toLowerCase() !== trimmedQuery.toLowerCase()
      ? topResult.title
      : null;
  const placeholderLabel = scopeAction?.label ?? placeholder;

  const resultCount = results.length;
  const visibleRows = Math.max(1, Math.min(resultCount, maxRows));

  const nDiscs = Math.max(
    0,
    Math.min(
      actions.length,
      Math.floor(
        (widle - geometry.dockedBarMin) /
          (geometry.actionSize + geometry.actionGap),
      ),
    ),
  );
  const wbarDocked =
    widle - nDiscs * (geometry.actionSize + geometry.actionGap);
  const wres =
    viewportWidth > 0
      ? Math.min(
          (widle * geometry.resultsWidth) / geometry.idleWidth,
          viewportWidth - 32,
        )
      : (widle * geometry.resultsWidth) / geometry.idleWidth;
  // The bar centres the text line in its own height, which leaves an invisible
  // inset under the search text. The list owes the chips the same inset on the
  // other side, so the band sits optically centred: text → chips → first row
  // all measure the same.
  const barInset = Math.max(0, (geometry.barHeight - SEARCH_BOX_H) / 2);

  // Chips sit at `chipGap` from the search text line above and from the first
  // row below. The bar's own inset counts towards the above-gap, so a chipGap
  // under it would put the chips inside the text line — floor the pair at the
  // inset instead, which keeps the two sides equal for every dial value.
  const chipGapEff = Math.max(geometry.chipGap, barInset);
  const chipGapTop = chipGapEff - barInset;

  const hres =
    geometry.barHeight +
    chipGapTop +
    geometry.chipHeight +
    chipGapEff +
    visibleRows * geometry.rowHeight +
    geometry.panelPad;

  const targetW =
    phase === "results" ? wres : phase === "docked" ? wbarDocked : widle;
  const targetH = phase === "results" ? hres : geometry.barHeight;
  const targetR =
    phase === "results" ? geometry.panelRadius : geometry.barHeight / 2;

  /* ---------------- motion values ---------------- */

  const w = useMotionValue(geometry.idleWidth);
  const h = useMotionValue(geometry.barHeight);
  const r = useMotionValue(geometry.barHeight / 2);
  const invalidation = useMotionValue(0);
  const glass = useMotionValue(0);

  const left = useTransform<number, number>([w, invalidation], ([latestW]) =>
    Math.min(0, (widle - latestW) / 2),
  );
  const gooOpacity = useTransform(glass, (value) => 1 - value);
  const wVelocity = useVelocity(w);
  const squash = useTransform(wVelocity, (velocity) =>
    reducedMotion ? 0 : Math.min(Math.abs(velocity) * goo.jelly, goo.maxSquash),
  );
  const jellyScaleY = useTransform(squash, (value) => 1 - value);
  const jellyScaleX = useTransform(squash, (value) => 1 + value * 0.5);

  const discsRef = React.useRef<DiscMotion[]>([]);
  if (discsRef.current.length < actions.length) {
    for (let index = discsRef.current.length; index < actions.length; index += 1) {
      discsRef.current.push({
        dx: motionValue(
          -(index + 1) * (geometry.actionSize + geometry.actionGap),
        ),
        scale: motionValue(0.4),
        opacity: motionValue(0),
      });
    }
  }

  /* ---------------- geometry measurement ---------------- */

  React.useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const applyWidth = (width: number) => {
      if (width > 0) {
        setWidle((previous) =>
          Math.abs(previous - width) > 0.5 ? width : previous,
        );
      }
    };
    // offsetWidth is layout size: reading the rect during the entrance
    // spring would measure through the 0.94 scale.
    applyWidth(frame.offsetWidth);
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) applyWidth(entry.contentRect.width);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [present]);

  React.useEffect(() => {
    invalidation.set(invalidation.get() + 1);
  }, [widle, invalidation]);

  React.useEffect(() => {
    const update = () => setViewportWidth(window.innerWidth);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  /* ---------------- phase derivation ---------------- */

  React.useEffect(() => {
    setPhase((current) => {
      if (!present || current === "closing") return current;
      if (showResults) return current === "results" ? current : "results";
      return current === "idle" ? current : "idle";
    });
  }, [showResults, present]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [resultIds]);

  React.useEffect(() => {
    if (!queryMountedRef.current) {
      queryMountedRef.current = true;
      return;
    }
    onQueryChangeRef.current?.(query);
  }, [query]);

  React.useEffect(() => {
    if (!showResults) {
      setAnnouncement("");
      return;
    }
    const timer = window.setTimeout(() => {
      setAnnouncement(`${resultCount} results`);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [showResults, resultCount]);

  /* ---------------- geometry animation ---------------- */

  React.useEffect(() => {
    if (!present && !closing) return;

    if (closing) {
      // Clip the results away on the way out: the tray springs shut to the
      // bar height, so most of the dialog is gone before the fade tail.
      const spring = springTransition(springs.exitSpring, slowMo);
      const controls = reducedMotion
        ? [
            animate(w, widle, { duration: msToSeconds(160, slowMo), ease: EASE_OUT }),
            animate(h, geometry.barHeight, {
              duration: msToSeconds(160, slowMo),
              ease: EASE_OUT,
            }),
            animate(r, geometry.barHeight / 2, {
              duration: msToSeconds(160, slowMo),
              ease: EASE_OUT,
            }),
          ]
        : [
            animate(w, widle, spring),
            animate(h, geometry.barHeight, spring),
            animate(r, geometry.barHeight / 2, spring),
          ];
      return () => controls.forEach((control) => control.stop());
    }

    if (!geometryPrimedRef.current) {
      w.jump(targetW);
      h.jump(targetH);
      r.jump(targetR);
      geometryPrimedRef.current = true;
      return;
    }

    const currentH = h.get();
    const heightChanging = Math.abs(targetH - currentH) > 0.5;
    const growing = targetH > currentH;
    const widthDelay = delaySeconds(
      heightChanging && !growing ? resultsCfg.heightLag : 0,
      slowMo,
    );
    const heightDelay = delaySeconds(
      heightChanging && growing ? resultsCfg.heightLag : 0,
      slowMo,
    );

    const controls: Array<{ stop: () => void }> = [];

    if (reducedMotion) {
      const duration = msToSeconds(160, slowMo);
      controls.push(animate(w, targetW, { duration, ease: EASE }));
      controls.push(animate(h, targetH, { duration, ease: EASE }));
      controls.push(animate(r, targetR, { duration, ease: EASE }));
    } else {
      controls.push(
        animate(w, targetW, {
          ...springTransition(springs.widthSpring, slowMo),
          delay: widthDelay,
        }),
      );
      controls.push(
        animate(h, targetH, {
          ...springTransition(springs.heightSpring, slowMo),
          delay: heightDelay,
        }),
      );
      controls.push(
        animate(r, targetR, {
          duration: Math.max(0.01, springs.openSpring.visualDuration * slowMo),
          ease: EASE,
        }),
      );
    }

    return () => controls.forEach((control) => control.stop());
  }, [
    present,
    closing,
    targetW,
    targetH,
    targetR,
    widle,
    resultsCfg.heightLag,
    springs.widthSpring.visualDuration,
    springs.widthSpring.bounce,
    springs.heightSpring.visualDuration,
    springs.heightSpring.bounce,
    springs.openSpring.visualDuration,
    springs.exitSpring.visualDuration,
    springs.exitSpring.bounce,
    slowMo,
    reducedMotion,
    w,
    h,
    r,
  ]);

  /* ---------------- glass / goo crossfade ---------------- */

  React.useEffect(() => {
    if (!present || closing) return;

    if (showResults) {
      const controls = animate(glass, 1, {
        duration: msToSeconds(text.crossfade, slowMo),
        ease: EASE,
      });
      void controls.then(() => {
        if (showResultsRef.current) setGooOn(false);
      });
      return () => controls.stop();
    }

    setGooOn(true);
    const controls = animate(glass, 0, {
      duration: msToSeconds(text.crossfade, slowMo),
      ease: EASE,
    });
    return () => controls.stop();
  }, [present, closing, showResults, text.crossfade, slowMo, glass]);

  /* ---------------- dock timing ---------------- */

  const bumpDock = React.useCallback(() => {
    if (phaseRef.current !== "idle") return;
    setDockEpoch((epoch) => (epoch + 1) % 1_000_000);
  }, [phaseRef]);

  React.useEffect(() => {
    if (!present || phase !== "idle" || showResults || pointerOnBar) return;
    const timer = window.setTimeout(() => {
      setPhase("docked");
    }, Math.round(Math.max(0, dock.delay) * slowMo));
    return () => window.clearTimeout(timer);
  }, [
    present,
    phase,
    showResults,
    pointerOnBar,
    dockEpoch,
    dock.delay,
    slowMo,
  ]);

  /* ---------------- dock disc motion ---------------- */

  const discSignature = actions.map((action) => action.id).join("|");

  React.useEffect(() => {
    if (!present || closing) return;

    const docked = phase === "docked";
    const controls: Array<{ stop: () => void }> = [];

    actions.slice(0, nDiscs).forEach((_, index) => {
      const disc = discsRef.current[index];
      if (!disc) return;
      const hiddenDx =
        -(index + 1) * (geometry.actionSize + geometry.actionGap);
      const staggerIndex = docked ? index : nDiscs - 1 - index;
      const delay = reducedMotion
        ? 0
        : delaySeconds(staggerIndex * goo.stagger, slowMo);

      if (reducedMotion) {
        disc.dx.jump(0);
        disc.scale.jump(1);
        controls.push(
          animate(disc.opacity, docked ? 1 : 0, {
            duration: msToSeconds(160, slowMo),
            ease: EASE,
            delay,
          }),
        );
        return;
      }

      controls.push(
        animate(disc.dx, docked ? 0 : hiddenDx, {
          ...springTransition(springs.gooSpring, slowMo),
          delay,
        }),
      );
      controls.push(
        animate(disc.scale, docked ? 1 : 0.4, {
          ...springTransition(springs.gooSpring, slowMo),
          delay,
        }),
      );
      controls.push(
        animate(disc.opacity, docked ? 1 : 0, {
          duration: msToSeconds(docked ? 220 : 160, slowMo),
          ease: EASE,
          delay: docked ? delay : 0,
        }),
      );
    });

    return () => controls.forEach((control) => control.stop());
  }, [
    present,
    closing,
    phase,
    discSignature,
    nDiscs,
    geometry.actionSize,
    geometry.actionGap,
    goo.stagger,
    springs.gooSpring.visualDuration,
    springs.gooSpring.bounce,
    slowMo,
    reducedMotion,
  ]);

  /* ---------------- open / close ---------------- */

  const rememberFocus = React.useCallback(() => {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    if (frameRef.current?.contains(active)) return;
    restoreFocusRef.current = active;
  }, []);

  const restoreFocus = React.useCallback(() => {
    const target = restoreFocusRef.current;
    restoreFocusRef.current = null;
    if (target && target.isConnected) {
      target.focus({ preventScroll: true });
    }
  }, []);

  const resolveCloses = React.useCallback(() => {
    const resolvers = closeResolversRef.current.splice(0);
    resolvers.forEach((resolve) => resolve());
  }, []);

  const openSpotlight = React.useCallback(
    (notify = true) => {
      if (!presentRef.current || phaseRef.current === "closing") cue("open", { emphasis: "subtle" });
      if (presentRef.current && phaseRef.current !== "closing") {
        inputRef.current?.focus({ preventScroll: true });
        return;
      }
      if (!presentRef.current) {
        rememberFocus();
      }
      resolveCloses();
      setPointerOnBar(false);
      setPresent(true);
      setPhase(showResultsRef.current ? "results" : "idle");
      if (notify) onOpenChangeRef.current?.(true);
    },
    [presentRef, phaseRef, rememberFocus, resolveCloses],
  );

  const closeSpotlight = React.useCallback(
    (notify = true) => {
      typeGenRef.current += 1;
      if (phaseRef.current === "closing") return;
      if (presentRef.current) cue("close", { emphasis: "subtle" });
      if (!presentRef.current) {
        resolveCloses();
        if (notify) onOpenChangeRef.current?.(false);
        return;
      }
      if (notify) onOpenChangeRef.current?.(false);
      setPhase("closing");
      setPresent(false);
    },
    [presentRef, phaseRef, resolveCloses],
  );

  const openSpotlightRef = useLatest(openSpotlight);
  const closeSpotlightRef = useLatest(closeSpotlight);

  const handleExitComplete = React.useCallback(() => {
    if (presentRef.current) return;
    setPhase("idle");
    setQuery("");
    setScope(null);
    setActiveIndex(0);
    setGooOn(true);
    setPointerOnBar(false);
    glass.jump(0);
    w.jump(geometry.idleWidth);
    h.jump(geometry.barHeight);
    r.jump(geometry.barHeight / 2);
    geometryPrimedRef.current = false;
    restoreFocus();
    resolveCloses();
  }, [
    presentRef,
    glass,
    w,
    h,
    r,
    geometry.idleWidth,
    geometry.barHeight,
    restoreFocus,
    resolveCloses,
  ]);

  // Controlled open prop acts as a request channel, not as a second source of
  // truth for the exit animation.
  const prevOpenPropRef = React.useRef(openProp);
  React.useEffect(() => {
    if (openProp === undefined) {
      prevOpenPropRef.current = openProp;
      return;
    }
    if (prevOpenPropRef.current === openProp) return;
    prevOpenPropRef.current = openProp;
    if (openProp) openSpotlightRef.current(false);
    else closeSpotlightRef.current(false);
  }, [openProp, openSpotlightRef, closeSpotlightRef]);

  React.useEffect(() => {
    if (!present) return;
    const frame = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [present]);

  React.useEffect(() => {
    if (!present) return;
    const active = document.activeElement;
    if (!restoreFocusRef.current && active instanceof HTMLElement) {
      restoreFocusRef.current = active;
    }
  }, [present]);

  // Resolve pending closes if the component unmounts mid-exit.
  React.useEffect(() => resolveCloses, [resolveCloses]);

  React.useEffect(() => {
    if (!hotkey) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      if (event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (presentRef.current && phaseRef.current !== "closing") {
        closeSpotlightRef.current(true);
      } else {
        openSpotlightRef.current(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hotkey, presentRef, phaseRef, openSpotlightRef, closeSpotlightRef]);

  React.useEffect(() => {
    if (!present) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (phaseRef.current === "closing") return;
      event.preventDefault();
      if (queryRef.current !== "") {
        setQuery("");
      } else {
        closeSpotlightRef.current(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [present, phaseRef, queryRef, closeSpotlightRef]);

  /* ---------------- imperative handle ---------------- */

  React.useImperativeHandle(
    ref,
    () => ({
      open() {
        openSpotlight(true);
      },
      close() {
        return new Promise<void>((resolve) => {
          if (phaseRef.current === "closing") {
            closeResolversRef.current.push(resolve);
            return;
          }
          if (!presentRef.current) {
            resolve();
            return;
          }
          closeResolversRef.current.push(resolve);
          closeSpotlight(true);
        });
      },
      async type(value: string) {
        if (!presentRef.current) {
          // open() commits on the next frame; let an immediate open().type() sequence through.
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          });
        }
        if (!presentRef.current) return;
        const generation = (typeGenRef.current += 1);
        let acc = queryRef.current;
        for (let index = 0; index < value.length; index += 1) {
          await new Promise<void>((resolve) =>
            window.setTimeout(resolve, typeInterval * slowMo),
          );
          if (generation !== typeGenRef.current || !presentRef.current) return;
          acc += value[index];
          setQuery(acc);
        }
      },
      clear() {
        typeGenRef.current += 1;
        setQuery("");
      },
      reset() {
        typeGenRef.current += 1;
        resolveCloses();
        const wasVisible =
          presentRef.current || phaseRef.current === "closing";
        setPresent(false);
        setPhase("idle");
        setQuery("");
        setScope(null);
        setActiveIndex(0);
        setGooOn(true);
        setPointerOnBar(false);
        glass.jump(0);
        w.jump(geometry.idleWidth);
        h.jump(geometry.barHeight);
        r.jump(geometry.barHeight / 2);
        geometryPrimedRef.current = false;
        restoreFocus();
        if (wasVisible) onOpenChangeRef.current?.(false);
      },
    }),
    [
      openSpotlight,
      closeSpotlight,
      typeInterval,
      slowMo,
      presentRef,
      phaseRef,
      queryRef,
      resolveCloses,
      glass,
      w,
      h,
      r,
      geometry.idleWidth,
      geometry.barHeight,
      restoreFocus,
    ],
  );

  /* ---------------- selection & input ---------------- */

  const selectItem = React.useCallback(
    (item: SpotlightItem) => {
      cue("select");
      onSelectRef.current?.(item);
      closeSpotlight(true);
    },
    [onSelectRef, closeSpotlight],
  );

  const selectScope = React.useCallback(
    (action: SpotlightAction) => {
      cue("select");
      bumpDock();
      setScope(action.id);
      onActionSelectRef.current?.(action.id);
      requestAnimationFrame(() => {
        inputRef.current?.focus({ preventScroll: true });
      });
    },
    [bumpDock, onActionSelectRef],
  );


  // Hover moves the active row but must not move the list under the cursor;
  // only keyboard navigation is allowed to scroll it.
  const navSourceRef = React.useRef<"pointer" | "keyboard">("keyboard");
  const setActiveFromPointer = React.useCallback((index: number) => {
    navSourceRef.current = "pointer";
    setActiveIndex(index);
  }, []);

  const handleInputKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    bumpDock();

    if (event.key === "Tab" && suffix) {
      event.preventDefault();
      setQuery(topResult?.title ?? "");
      return;
    }

    if (event.key === "Backspace" && query === "" && scope) {
      setScope(null);
    }
  };

  const handleBarPointerDown = () => {
    if (phase === "docked") {
      setPhase("idle");
    }
    bumpDock();
  };

  const handleBarPointerEnter = () => {
    setPointerOnBar(true);
    if (phase === "docked") {
      setPhase("idle");
    }
    bumpDock();
  };

  React.useEffect(() => {
    if (!showResults) return;
    const list = listRef.current;
    if (!list) return;
    const active = list.querySelector<HTMLElement>(
      '[role="option"][aria-selected="true"]',
    );
    if (!active) return;
    // Pointer-driven active changes (hover) highlight only — scrolling there
    // would slide the list out from under the mouse. Consume the flag so the
    // next programmatic change (new results) still re-anchors the list.
    if (navSourceRef.current === "pointer") {
      navSourceRef.current = "keyboard";
      return;
    }
    // `scrollIntoView({ block: "nearest" })` leaves a row parked against the
    // scroll edge, so its pill reads as clipped while arrowing through the
    // list. Keep a whole row of breathing room on both sides instead.
    const pad = geometry.rowHeight;
    // Layout offsets, not rects: rows are mid layout-spring on every arrow
    // press, and a transformed rect makes the scroll target land short. The
    // list and its rows usually share an offsetParent, so subtracting the
    // list's own offset gives the row's position inside the scroll content.
    const rowTop =
      active.offsetParent === list.offsetParent
        ? active.offsetTop - list.offsetTop
        : active.getBoundingClientRect().top -
          list.getBoundingClientRect().top +
          list.scrollTop;
    const rowBottom = rowTop + geometry.rowHeight;
    const viewTop = list.scrollTop;
    const viewBottom = viewTop + list.clientHeight;
    if (rowTop < viewTop + pad) {
      list.scrollTop = rowTop - pad;
    } else if (rowBottom > viewBottom - pad) {
      list.scrollTop = rowBottom - list.clientHeight + pad;
    }
  }, [safeActive, showResults, resultIds, geometry.rowHeight]);

  // Soften whichever edge the list is scrolled against: the band under the
  // cut grows with the overflow, so pills never look sliced mid-row.
  React.useEffect(() => {
    if (!showResults) return;
    const list = listRef.current;
    if (!list) return;
    const sync = () => {
      const overflow = Math.max(0, list.scrollHeight - list.clientHeight);
      const top = Math.min(EDGE_FADE_PX, Math.max(0, list.scrollTop));
      const bottom = Math.min(
        EDGE_FADE_PX,
        Math.max(0, overflow - list.scrollTop),
      );
      list.style.setProperty("--sp-fade-top", `${top}px`);
      list.style.setProperty("--sp-fade-bottom", `${bottom}px`);
    };
    sync();
    list.addEventListener("scroll", sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(list);
    return () => {
      list.removeEventListener("scroll", sync);
      observer.disconnect();
    };
  }, [showResults, resultIds]);

  const gooActive = gooOn && !reducedMotion;

  return (
    <Command
      filter={false}
      query={query}
      onQueryChange={(next) => {
        typeGenRef.current += 1;
        setQuery(next);
        bumpDock();
      }}
      value={results[safeActive]?.id ?? null}
      onValueChange={(next, details) => {
        const index = results.findIndex((item) => item.id === next);
        if (index < 0) return;
        // Hover moves the highlight but must not scroll the list out from under the pointer.
        if (details.reason === "item-hover") setActiveFromPointer(index);
        else {
          navSourceRef.current = "keyboard";
          setActiveIndex(index);
        }
      }}
      onAction={(next) => {
        const item = results.find((entry) => entry.id === next);
        if (item) selectItem(item);
      }}
      className="contents"
    >
    <MotionConfig reducedMotion="user">
      <LayoutGroup id={layoutId}>
        <AnimatePresence onExitComplete={handleExitComplete}>
          {present && (
            <motion.div
              key="spotlight"
              className={cn("fixed inset-0 z-[80]", className)}
              exit={{ pointerEvents: "none" }}
            >
              <div
                aria-hidden
                className="absolute inset-0"
                onPointerDown={() => closeSpotlight(true)}
              />

              <div
                className={cn(
                  TOKEN_CLASSES,
                  "pointer-events-none fixed inset-x-0 flex justify-center",
                )}
                style={{ top: `${geometry.topOffsetVh}vh` }}
              >
                <svg
                  aria-hidden
                  className="pointer-events-none absolute size-0"
                >
                  <defs>
                    <filter
                      id={gooId}
                      colorInterpolationFilters="sRGB"
                      x="-20%"
                      y="-60%"
                      width="140%"
                      height="220%"
                    >
                      <feGaussianBlur
                        in="SourceGraphic"
                        stdDeviation={goo.blur}
                      />
                      <feColorMatrix
                        type="matrix"
                        values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${goo.alphaMul} ${goo.alphaOff}`}
                      />
                    </filter>
                  </defs>
                </svg>

                <motion.div
                  ref={frameRef}
                  className="relative pointer-events-none"
                  style={{
                    width: `min(${geometry.idleWidth}px, calc(100vw - 32px))`,
                    height: h,
                  }}
                  initial={{ scale: 0.94, opacity: 0, filter: "blur(0px)" }}
                  animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
                  exit={{
                    scale: exit.scale,
                    opacity: 0,
                    filter: `blur(${exit.blur}px)`,
                    transition: {
                      scale: springTransition(springs.exitSpring, slowMo),
                      opacity: {
                        duration: msToSeconds(exit.fade, slowMo),
                        ease: EASE_OUT,
                      },
                      // blur lands while the dialog is still on screen, then
                      // the front-loaded fade carries the smear out.
                      filter: {
                        duration: msToSeconds(exit.fade * 0.35, slowMo),
                        ease: EASE_OUT,
                      },
                    },
                  }}
                  transition={springTransition(springs.openSpring, slowMo)}
                >
                  {/* fills only — the goo filter never touches text or icons */}
                  <motion.div
                    aria-hidden
                    className="pointer-events-none absolute left-0 top-0"
                    style={{
                      width: widle,
                      height: h,
                      opacity: gooOpacity,
                      filter: gooActive ? `url(#${gooId})` : undefined,
                    }}
                  >
                    <motion.div
                      className="absolute left-0 top-0 bg-[var(--sp-fill)]"
                      style={{
                        width: w,
                        height: h,
                        borderRadius: r,
                        left,
                        scaleX: jellyScaleX,
                        scaleY: jellyScaleY,
                        transformOrigin: "50% 50%",
                      }}
                    />
                    {actions.slice(0, nDiscs).map((action, index) => {
                      const disc = discsRef.current[index];
                      if (!disc) return null;
                      const slotLeft =
                        wbarDocked +
                        geometry.actionGap +
                        index * (geometry.actionSize + geometry.actionGap);
                      return (
                        <motion.div
                          key={action.id}
                          className="absolute rounded-full bg-[var(--sp-fill)]"
                          style={{
                            left: slotLeft,
                            top: (geometry.barHeight - geometry.actionSize) / 2,
                            width: geometry.actionSize,
                            height: geometry.actionSize,
                            x: disc.dx,
                            scale: disc.scale,
                            opacity: disc.opacity,
                          }}
                        />
                      );
                    })}
                  </motion.div>

                  <motion.div
                    aria-hidden
                    className="pointer-events-none absolute left-0 top-0 bg-[var(--sp-glass)] backdrop-blur-2xl backdrop-saturate-150"
                    style={{
                      width: w,
                      height: h,
                      borderRadius: r,
                      left,
                      opacity: glass,
                    }}
                  />

                  <motion.div
                    className="absolute left-0 top-0"
                    style={{
                      width: w,
                      height: h,
                      left,
                      pointerEvents: closing ? "none" : "auto",
                    }}
                    onPointerMove={bumpDock}
                  >
                    <div
                      className="absolute left-0 top-0 flex w-full items-center"
                      style={{
                        height: geometry.barHeight,
                        paddingInline: geometry.barPad,
                      }}
                      onPointerDown={handleBarPointerDown}
                      onPointerEnter={handleBarPointerEnter}
                      onPointerLeave={() => setPointerOnBar(false)}
                      onPointerMove={bumpDock}
                      onClick={() => inputRef.current?.focus({ preventScroll: true })}
                    >
                      <span className="shrink-0 text-[var(--sp-muted)]">
                        <MagnifierIcon />
                      </span>

                      <div
                        className="relative ml-3 min-w-0 flex-1"
                        style={{ height: SEARCH_BOX_H }}
                      >
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-0 flex items-center"
                          style={{ fontFamily: FONT_STACK }}
                        >
                          <AnimatePresence mode="popLayout" initial={false}>
                            {query === "" ? (
                              <motion.span
                                key={`placeholder:${placeholderLabel}`}
                                className="whitespace-nowrap text-[16px] font-normal tracking-[-0.01em] text-[var(--sp-muted)]"
                                initial={{
                                  opacity: 0,
                                  filter: reducedMotion
                                    ? "blur(0px)"
                                    : `blur(${text.blur}px)`,
                                }}
                                animate={{ opacity: 1, filter: "blur(0px)" }}
                                exit={{
                                  opacity: 0,
                                  filter: reducedMotion
                                    ? "blur(0px)"
                                    : `blur(${text.blur}px)`,
                                }}
                                transition={{
                                  duration: msToSeconds(text.crossfade, slowMo),
                                  ease: EASE,
                                }}
                              >
                                {placeholderLabel}
                              </motion.span>
                            ) : (
                              <motion.span
                                key="typed"
                                className="flex items-center whitespace-nowrap text-[16px] font-normal tracking-[-0.01em]"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{
                                  duration: msToSeconds(140, slowMo),
                                  ease: EASE,
                                }}
                              >
                                <span className="text-transparent">{query}</span>
                                {suffix && (
                                  <span
                                    className="rounded-[8px] bg-[var(--sp-select)] text-[var(--sp-text)]"
                                    style={{
                                      paddingInline: 6,
                                      marginInline: -6,
                                    }}
                                  >
                                    {`\u00A0—\u00A0${suffix}`}
                                  </span>
                                )}
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </div>

                        <CommandInput
                          ref={inputRef}
                          type="text"
                          aria-label={placeholder}
                          autoComplete="off"
                          autoCorrect="off"
                          autoCapitalize="off"
                          spellCheck={false}
                          placeholder={placeholder}
                          onKeyDown={handleInputKeyDown}
                          data-cuelume-type=""
                          onFocus={() => {
                            if (phase === "docked") setPhase("idle");
                            bumpDock();
                          }}
                          className="absolute inset-0 h-full w-full bg-transparent p-0 text-[16px] font-normal tracking-[-0.01em] text-[var(--sp-ink)] outline-none placeholder:text-transparent focus:outline-none"
                          style={{
                            fontFamily: FONT_STACK,
                            caretColor: "var(--sp-ink)",
                          }}
                        />
                      </div>
                    </div>

                    <motion.div
                      className="pointer-events-none absolute inset-x-0 top-0 overflow-hidden"
                      style={{
                        height: h,
                        borderBottomLeftRadius: r,
                        borderBottomRightRadius: r,
                      }}
                    >
                      <AnimatePresence>
                        {showResults && (
                          <motion.div
                            key="results"
                            className="absolute inset-x-0"
                            style={{
                              top: geometry.barHeight,
                              pointerEvents: closing ? "none" : "auto",
                            }}
                          initial={{
                            opacity: 0,
                            filter: reducedMotion
                              ? "blur(0px)"
                              : `blur(${text.blur}px)`,
                          }}
                          animate={{ opacity: 1, filter: "blur(0px)" }}
                          exit={{
                            opacity: 0,
                            filter: reducedMotion
                              ? "blur(0px)"
                              : `blur(${text.blur}px)`,
                            transition: {
                              duration: msToSeconds(resultsCfg.fadeOut, slowMo),
                              ease: EASE,
                            },
                          }}
                          transition={{
                            duration: msToSeconds(text.crossfade, slowMo),
                            ease: EASE,
                          }}
                        >
                          <div
                            className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                            style={{
                              height: geometry.chipHeight,
                              marginTop: chipGapTop,
                              marginBottom: chipGapEff,
                              marginInline: geometry.panelPad,
                            }}
                          >
                            {suggestions.map((item) => (
                              <Button
                                key={item.id}
                                onClick={() => selectItem(item)}
                                className={cn(
                                  "shrink-0 select-none rounded-full bg-[var(--sp-chip)] px-3.5 text-[14px] font-medium text-[var(--sp-text)] hover:bg-[var(--sp-row-hover)]",
                                  FOCUS_RING,
                                )}
                                style={{ height: geometry.chipHeight }}
                              >
                                {item.title}
                              </Button>
                            ))}
                          </div>

                          <CommandList
                            ref={listRef}
                            aria-label="Search results"
                            className="overflow-y-auto [scrollbar-color:var(--sp-faint)_transparent] [scrollbar-width:thin]"
                            style={
                              {
                                marginInline: geometry.panelPad,
                                maxHeight: maxRows * geometry.rowHeight,
                                WebkitMaskImage: EDGE_MASK,
                                maskImage: EDGE_MASK,
                              } as React.CSSProperties
                            }
                          >
                            <AnimatePresence mode="popLayout">
                              {results.map((item, index) => {
                                const isActive = index === safeActive;
                                return (
                                  <CommandItem
                                    key={item.id}
                                    value={item.id}
                                    label={item.title}
                                    className={cn(
                                      "flex cursor-pointer select-none items-center gap-3 px-3",
                                      isActive && "bg-[var(--sp-selected)]",
                                    )}
                                    render={
                                  <motion.div
                                    layout={closing ? false : "position"}
                                    initial={{ opacity: 0, y: 6 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{
                                      opacity: 0,
                                      transition: {
                                        duration: msToSeconds(
                                          resultsCfg.fadeOut,
                                          slowMo,
                                        ),
                                        ease: EASE,
                                      },
                                    }}
                                    transition={{
                                      layout: springTransition(
                                        springs.rowSpring,
                                        slowMo,
                                      ),
                                      default: {
                                        ...springTransition(
                                          springs.rowSpring,
                                          slowMo,
                                        ),
                                        delay: reducedMotion
                                          ? 0
                                          : delaySeconds(
                                              resultsCfg.rowsDelay +
                                                index * resultsCfg.rowsStagger,
                                              slowMo,
                                            ),
                                      },
                                    }}
                                    style={{
                                      height: geometry.rowHeight,
                                      borderRadius: ROW_RADIUS,
                                    }}
                                  />
                                    }
                                  >
                                    <span
                                      className="flex shrink-0 items-center justify-center rounded-full bg-[var(--sp-chip)] text-[var(--sp-muted)]"
                                      style={{
                                        width: geometry.rowIconSize,
                                        height: geometry.rowIconSize,
                                      }}
                                    >
                                      <span className="flex size-5 items-center justify-center">
                                        {item.icon ?? (
                                          <KindGlyph kind={item.kind} size={18} />
                                        )}
                                      </span>
                                    </span>

                                    <span className="flex min-w-0 flex-1 flex-col justify-center">
                                      <span className="truncate text-[16px] font-medium leading-tight text-[var(--sp-ink)]">
                                        {item.title}
                                      </span>
                                      {(item.subtitle ?? item.meta) && (
                                        <span className="truncate text-[15px] leading-tight text-[var(--sp-muted)]">
                                          {item.subtitle ?? item.meta}
                                        </span>
                                      )}
                                    </span>

                                    {index === 0 && trimmedQuery !== "" && (
                                      <span className="ml-2 flex shrink-0 items-center gap-2 pl-2">
                                        <span className="whitespace-nowrap text-[13px] text-[var(--sp-muted)]">
                                          Search {item.title}
                                        </span>
                                        <kbd className="flex h-6 items-center rounded-[8px] bg-[var(--sp-kbd)] px-2 text-[12px] font-medium text-[var(--sp-muted)]">
                                          tab
                                        </kbd>
                                      </span>
                                    )}
                                  </CommandItem>
                                );
                              })}
                            </AnimatePresence>

                            {resultCount === 0 && (
                              <li
                                className="flex select-none items-center px-3 text-[15px] text-[var(--sp-muted)]"
                                style={{
                                  height: geometry.rowHeight,
                                  borderRadius: ROW_RADIUS,
                                }}
                              >
                                {`No results for "${trimmedQuery}"`}
                              </li>
                            )}
                          </CommandList>
                        </motion.div>
                      )}
                      </AnimatePresence>
                    </motion.div>

                    {actions.slice(0, nDiscs).map((action, index) => {
                      const disc = discsRef.current[index];
                      if (!disc) return null;
                      const slotLeft =
                        wbarDocked +
                        geometry.actionGap +
                        index * (geometry.actionSize + geometry.actionGap);
                      const docked = phase === "docked";
                      return (
                        <Button
                          key={action.id}
                          aria-label={action.label}
                          aria-hidden={!docked}
                          tabIndex={docked ? 0 : -1}
                          onClick={() => selectScope(action)}
                          className={cn(
                            "absolute flex items-center justify-center rounded-full bg-transparent p-0 text-[var(--sp-muted)]",
                            FOCUS_RING,
                          )}
                          render={<motion.button whileHover="hover" whileTap="tap" style={{
                            left: slotLeft,
                            top:
                              (geometry.barHeight - geometry.actionSize) / 2,
                            width: geometry.actionSize,
                            height: geometry.actionSize,
                            x: disc.dx,
                            scale: disc.scale,
                            opacity: disc.opacity,
                            pointerEvents: docked ? "auto" : "none",
                          }} />}
                        >
                          <motion.span
                            className="flex items-center justify-center"
                            variants={{
                              hover: {
                                scale: 1.06,
                                transition: springTransition(
                                  springs.menuSpring,
                                  slowMo,
                                ),
                              },
                              tap: {
                                scale: 0.94,
                                transition: springTransition(
                                  springs.popSpring,
                                  slowMo,
                                ),
                              },
                            }}
                          >
                            <span className="flex size-[22px] items-center justify-center [&>svg]:size-[22px]">
                              {action.icon ?? (
                                <KindGlyph kind={action.kind} size={22} />
                              )}
                            </span>
                          </motion.span>
                        </Button>
                      );
                    })}
                  </motion.div>

                  <div className="sr-only" aria-live="polite">
                    {announcement}
                  </div>
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </LayoutGroup>
    </MotionConfig>
    </Command>
  );
});

SpotlightSearch.displayName = "SpotlightSearch";
