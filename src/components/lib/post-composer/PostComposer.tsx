"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useFollowValue,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { Check, ImagePlus, Plus, X } from "lucide-react";
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { cn } from "../../../lib/utils";
import {
  CharCounter,
  type CounterSignal,
  type CounterState,
} from "./CharCounter";
import { ComposerTextarea } from "./ComposerTextarea";
import { MediaGrid } from "./MediaGrid";
import {
  useFilePipeline,
  type ComposerImage,
  type FileRejection,
} from "./useFilePipeline";
import { countChars, splitAt, type CountMode } from "./charCount";
import { useMeasuredSize } from "./useMeasuredSize";
import {
  EASE,
  SPRING_PRESETS,
  clamp01,
  springOptions,
  smoothstep,
  lerp,
  type SpringDials,
  type SpringGroup,
  type SpringPreset,
} from "./config";
import type { Layout3 } from "./mediaLayout";
import { Button } from "@ui-sdk/react/button";

/* ------------------------------------------------------------------ */
/* Public config                                                       */
/* ------------------------------------------------------------------ */

export type Anchor = "start" | "center";
export type CloseOnOutside = "when-empty" | "always" | "never";
export type OverflowBehavior = "allow" | "block";

export type SpringsConfig = { preset: SpringPreset } & Record<
  SpringGroup,
  SpringDials
>;

export type PillConfig = {
  label: string;
  pillH: number;
  pillPad: number;
  btn: number;
  contentFadeStart: number;
  contentStagger: number;
  anchor: Anchor;
  reserveSpace: boolean;
  autoFocus: boolean;
  focusDelay: number;
  closeOnOutside: CloseOnOutside;
};

export type CardConfig = {
  cardW: number;
  cardPad: number;
  trayRadius: number;
  rowGap: number;
  closeSize: number;
  closeInset: number;
};

export type TextConfig = {
  fontSize: number;
  lineHeight: number;
  minRows: number;
  maxRows: number;
  fadeSize: number;
  submitShortcut: "mod-enter" | "none";
  placeholder: string;
};

export type CounterConfig = {
  maxChars: number;
  warnAt: number;
  countAt: number;
  ringSize: number;
  ringStroke: number;
  countMode: CountMode;
  overflowBehavior: OverflowBehavior;
  highlightExcess: boolean;
};

export type OverflowConfig = {
  popScale: number;
  numberShake: number;
  halo: boolean;
  cardNudge: number;
  cooldownMs: number;
};

export type MediaConfig = {
  maxImages: number;
  maxFileSizeMb: number;
  aspect: number;
  minMediaH: number;
  maxMediaH: number;
  tileGap: number;
  tileRadius: number;
  layout3: Layout3;
  dropH: number;
  tileEnterDelay: number;
  tileExitMs: number;
  dropOpens: boolean;
};

export type ShakeConfig = {
  amount: number;
  ms: number;
  captionMs: number;
};

export type ComposerLabels = {
  newPost: string;
  compose: string;
  close: string;
  textareaLabel: string;
  addImages: string;
  post: string;
  attachedImages: string;
  removeImage: (index: number, name: string) => string;
  dropZone: (max: number) => string;
  addToPost: (count: number, max: number) => string;
  limitReached: string;
  upTo: (max: number) => string;
  imagesOnly: string;
  imageTooLarge: (mb: number) => string;
  couldntPost: string;
  empty: string;
  overBy: (count: number) => string;
  overLimit: (count: number) => string;
  posting: string;
  posted: string;
  imageAdded: (total: number, max: number) => string;
  imageRemoved: (total: number, max: number) => string;
  charactersLeft: (count: number) => string;
  charactersOver: (count: number) => string;
};

export const DEFAULT_LABELS: ComposerLabels = {
  newPost: "New post",
  compose: "Compose post",
  close: "Close composer",
  textareaLabel: "Post text",
  addImages: "Add images",
  post: "Post",
  attachedImages: "Attached images",
  removeImage: (index, name) => `Remove image ${index}: ${name}`,
  dropZone: (max) => `Drop images to attach · up to ${max}`,
  addToPost: (count, max) => `Add to your post · ${count} of ${max}`,
  limitReached: "Limit reached",
  upTo: (max) => `Up to ${max} images`,
  imagesOnly: "Images only",
  imageTooLarge: (mb) => `Image too large (max ${mb} MB)`,
  couldntPost: "Couldn't post. Try again.",
  empty: "Post is empty",
  overBy: (count) => `Over by ${count}`,
  overLimit: (count) => `Over the limit by ${count}`,
  posting: "Posting",
  posted: "Posted",
  imageAdded: (total, max) => `Image added, ${total} of ${max}`,
  imageRemoved: (total, max) => `Image removed, ${total} of ${max}`,
  charactersLeft: (count) => `${count} characters left`,
  charactersOver: (count) => `${count} characters over the limit`,
};

export const DEFAULT_CONFIG = {
  springs: {
    preset: "calm" as SpringPreset,
    ...SPRING_PRESETS.calm,
  },
  pill: {
    label: "New post",
    pillH: 52,
    pillPad: 6,
    btn: 40,
    contentFadeStart: 0.45,
    contentStagger: 40,
    anchor: "start" as Anchor,
    reserveSpace: false,
    autoFocus: true,
    focusDelay: 0,
    closeOnOutside: "when-empty" as CloseOnOutside,
  },
  card: {
    cardW: 420,
    cardPad: 20,
    trayRadius: 24,
    rowGap: 12,
    closeSize: 32,
    closeInset: 14,
  },
  text: {
    fontSize: 18,
    lineHeight: 1.45,
    minRows: 3,
    maxRows: 8,
    fadeSize: 28,
    submitShortcut: "mod-enter" as "mod-enter" | "none",
    placeholder: "What's happening?",
  },
  counter: {
    maxChars: 280,
    warnAt: 20,
    countAt: 60,
    ringSize: 24,
    ringStroke: 3,
    countMode: "graphemes" as CountMode,
    overflowBehavior: "allow" as OverflowBehavior,
    highlightExcess: true,
  },
  overflow: {
    popScale: 1.2,
    numberShake: 3,
    halo: true,
    cardNudge: 2,
    cooldownMs: 90,
  },
  media: {
    maxImages: 4,
    maxFileSizeMb: 8,
    aspect: 0.62,
    minMediaH: 160,
    maxMediaH: 320,
    tileGap: 6,
    tileRadius: 16,
    layout3: "left-tall" as Layout3,
    dropH: 96,
    tileEnterDelay: 40,
    tileExitMs: 160,
    dropOpens: false,
  },
  shake: {
    amount: 8,
    ms: 420,
    captionMs: 2200,
  },
};

export type PostComposerConfig = {
  springs?: Partial<SpringsConfig>;
  pill?: Partial<PillConfig>;
  card?: Partial<CardConfig>;
  text?: Partial<TextConfig>;
  counter?: Partial<CounterConfig>;
  overflow?: Partial<OverflowConfig>;
  media?: Partial<MediaConfig>;
  shake?: Partial<ShakeConfig>;
};

export type PostComposerProps = {
  maxChars?: number;
  maxImages?: number;
  /** Bytes. */
  maxFileSize?: number;
  accept?: string;
  placeholder?: string;
  collapsedLabel?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  images?: ComposerImage[];
  onImagesChange?: (images: ComposerImage[]) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  onPost?: (payload: { text: string; images: File[] }) => void | Promise<void>;
  onPosted?: () => void;
  onFilesRejected?: (rejection: FileRejection) => void;
  labels?: Partial<ComposerLabels>;
  className?: string;
  /** Every dial value is also accepted through these grouped props. */
  config?: PostComposerConfig;
  springs?: Partial<SpringsConfig>;
  pill?: Partial<PillConfig>;
  card?: Partial<CardConfig>;
  text?: Partial<TextConfig>;
  counter?: Partial<CounterConfig>;
  overflow?: Partial<OverflowConfig>;
  media?: Partial<MediaConfig>;
  shake?: Partial<ShakeConfig>;
  reducedMotion?: boolean;
};

export type PostComposerHandle = {
  open: () => void;
  close: () => void;
  focus: () => void;
  addFiles: (files: File[] | FileList) => void;
  reset: () => void;
  post: () => void;
};

/* ------------------------------------------------------------------ */
/* Tokens and CSS                                                      */
/* ------------------------------------------------------------------ */

/** DESIGN.md: a nested pan sits one --lib-inset (4px) inside its parent. */
const NO_FILES: File[] = [];
const PAN_INSET = 4;

const TOKEN_CLASSES = [
  // The same stack the signature pad uses (DESIGN.md): the card is the tray,
  // the writing surface inside it is the field pan one inset in, and controls,
  // tiles and the drop zone are layer pans on that field. The Post control is
  // ink. Hues are reserved for status (warn / over / danger), never for chrome.
  "[--pc-page:var(--ground)] [--pc-card:var(--color-neutral-200)] dark:[--pc-card:var(--color-neutral-800)] [--pc-pan:white] dark:[--pc-pan:var(--color-neutral-900)]",
  "[--pc-pill:var(--lib-tray)]",
  "[--pc-ink:var(--lib-ink)] [--pc-muted:var(--lib-muted)]",
  "[--pc-placeholder:color-mix(in_srgb,var(--lib-muted)_90%,transparent)]",
  "[--pc-focus:var(--focus-ring)] [--pc-success:#2f9d5a] [--pc-on-success:white] dark:[--pc-success:#56d193] dark:[--pc-on-success:#101010]",
  "[--pc-strong:var(--color-neutral-900)] dark:[--pc-strong:var(--color-neutral-700)]",
  "[--pc-strong-hover:color-mix(in_srgb,var(--pc-strong)_90%,white)]",
  "[--pc-on-strong:white]",
  "[--pc-control:var(--color-neutral-300)] dark:[--pc-control:var(--color-neutral-700)]",
  "[--pc-control-hover:color-mix(in_srgb,var(--lib-layer)_86%,var(--lib-ink))]",
  "[--pc-tile:var(--pc-control)]",
  "[--pc-drop:var(--lib-layer)] [--pc-ring-track:var(--lib-layer)] [--pc-ring:var(--lib-ink)]",
  "[--pc-ring-warn:#d97706] [--pc-warn-text:#b45309] [--pc-ring-over:#dc2626]",
  "[--pc-danger:#dc2626] [--pc-halo:rgba(220,38,38,0.30)]",
  "[--pc-excess:rgba(220,38,38,0.16)] [--pc-caption:var(--lib-muted)]",
  // The remove disc sits on a photograph, not on a pan: a constant dark glass
  // keeps the white glyph readable over any image in either theme.
  "[--pc-tile-remove:rgba(0,0,0,0.38)]",
  "[--pc-tile-remove-hover:rgba(0,0,0,0.55)]",
  // Status tones lift for contrast on the dark pans.
  "dark:[--pc-ring-warn:#fbbf24] dark:[--pc-warn-text:#fbbf24] dark:[--pc-ring-over:#f87171]",
  "dark:[--pc-danger:#f87171] dark:[--pc-halo:rgba(248,113,113,0.30)]",
  "dark:[--pc-excess:rgba(248,113,113,0.28)]",
].join(" ");

const COMPONENT_CSS = `
.pc-root.pc-root :where(*):is(:focus-visible, [data-force-focus-visible]) {
  outline: none;
}
.pc-root .pc-textarea {
  scrollbar-width: none;
  font-family: inherit;
  height: auto;
  margin: 0;
  padding: 0;
  background: transparent;
  border: 0;
  outline: none;
  resize: none;
  transition: none;
}
.pc-root .pc-textarea::-webkit-scrollbar {
  display: none;
}
.pc-root .pc-textarea::placeholder {
  color: var(--pc-placeholder);
  opacity: 1;
}
.pc-counter .pc-ring-track {
  stroke: var(--pc-ring-track);
}
.pc-counter .pc-ring-progress {
  stroke: var(--pc-ring);
  transition: stroke 260ms ease;
}
.pc-counter[data-state="warn"] .pc-ring-progress {
  stroke: var(--pc-ring-warn);
}
.pc-counter[data-state="over"] .pc-ring-progress {
  stroke: var(--pc-ring-over);
}
.pc-counter .pc-count {
  color: var(--pc-muted);
  transition: color 260ms ease;
}
.pc-counter[data-state="warn"] .pc-count {
  color: var(--pc-warn-text);
}
.pc-counter[data-state="over"] .pc-count {
  color: var(--pc-ring-over);
}
.pc-circle, .pc-attach, .pc-post, .pc-tile-remove {
  transition: background-color 160ms ease, opacity 160ms ease;
}
.pc-circle svg, .pc-attach svg, .pc-tile-remove svg {
  transition: transform 160ms ease;
}
.pc-circle:hover:not([aria-disabled="true"]) { background: var(--pc-strong-hover); }
.pc-circle:focus-visible { background: var(--pc-strong-hover); }
.pc-circle:focus-visible svg { transform: scale(1.06); }
.pc-close {
  color: var(--pc-muted);
  transition: color 160ms ease, opacity 160ms ease;
}
.pc-close:hover:not([aria-disabled="true"]),
.pc-close:focus-visible { color: var(--pc-ink); }
.pc-root .pc-close:focus-visible {
  outline: 2px solid var(--pc-focus);
  outline-offset: 2px;
}
.pc-close svg { transition: transform 160ms ease; }
.pc-close:focus-visible svg { transform: scale(1.06); }
.pc-post, .pc-attach { box-shadow: inset 0 1px rgb(255 255 255 / 7%), inset 0 -1px rgb(0 0 0 / 6%); }
.pc-post { transition: background-color 160ms ease, color 160ms ease; }
.pc-post[data-posted="true"], .pc-post[data-posted="true"]:focus-visible { color: var(--pc-on-success); }
.pc-post:hover:not([aria-disabled="true"]) { background: var(--pc-strong-hover); }
.pc-post:focus-visible { background: var(--pc-strong-hover); }
.pc-attach:hover:not([aria-disabled="true"]) { background: var(--pc-control-hover); }
.pc-attach:focus-visible { background: var(--pc-control-hover); }
.pc-attach:focus-visible svg { transform: scale(1.06); }
.pc-tile-remove {
  background: transparent;
  -webkit-backdrop-filter: blur(0px);
  backdrop-filter: blur(0px);
  transition: background-color 160ms ease, opacity 160ms ease,
    -webkit-backdrop-filter 160ms ease, backdrop-filter 160ms ease;
}
.pc-tile .pc-tile-remove { opacity: 0; }
/* The disc is glass: clear over the photo until the tile is hovered, then a
   translucent ink wash over a blur, thickest under the pointer itself. */
.pc-tile:hover .pc-tile-remove,
.pc-tile:focus-within .pc-tile-remove {
  opacity: 1;
  background: var(--pc-tile-remove);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}
.pc-tile-remove:hover {
  background: var(--pc-tile-remove-hover);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}
.pc-tile-remove:focus-visible {
  background: var(--pc-tile-remove-hover);
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}
.pc-tile-remove:focus-visible svg { transform: scale(1.06); }
@media (hover: none) {
  .pc-tile .pc-tile-remove { opacity: 1; }
}
.pc-excess {
  background: var(--pc-excess);
  color: transparent;
  border-radius: 3px;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}
@media (prefers-reduced-motion: reduce) {
  .pc-counter .pc-ring-progress,
  .pc-counter .pc-count,
  .pc-close,
  .pc-circle, .pc-attach, .pc-post, .pc-tile-remove { transition-duration: 120ms; }
}
@media (forced-colors: active) {
  .pc-root [data-pc-tray] {
    outline: 1px solid CanvasText;
    outline-offset: -1px;
  }
  .pc-root .pc-attach,
  .pc-root .pc-post,
  .pc-root .pc-circle,
  .pc-root [data-pc-close],
  .pc-root .pc-tile-remove {
    outline: 1px solid CanvasText;
    outline-offset: -1px;
  }
  .pc-root [data-pc-close] { color: ButtonText; }
  .pc-root .pc-tile-remove {
    background: ButtonFace;
    color: ButtonText;
  }
  .pc-root .pc-ring-track { stroke: GrayText; }
  .pc-root .pc-ring-progress { stroke: Highlight; }
  .pc-root .pc-counter .pc-count { color: CanvasText; }
  .pc-root.pc-root :where(*):is(:focus-visible, [data-force-focus-visible]) {
    outline: 2px solid ButtonText;
    outline-offset: 2px;
  }
}
`;

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const LABEL_GAP = 10;
const MEDIA_GAP = 12;
const ROW_H = 40;


/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export const PostComposer = React.forwardRef<
  PostComposerHandle,
  PostComposerProps
>(function PostComposer(
  {
    maxChars: maxCharsProp,
    maxImages: maxImagesProp,
    maxFileSize: maxFileSizeProp,
    accept = "image/*",
    placeholder: placeholderProp,
    collapsedLabel: collapsedLabelProp,
    value: valueProp,
    defaultValue = "",
    onValueChange,
    images: imagesProp,
    onImagesChange,
    open: openProp,
    defaultOpen = false,
    onOpenChange,
    onPost,
    onPosted,
    onFilesRejected,
    labels: labelsProp,
    className,
    config: configProp,
    springs: springsPropRaw,
    pill: pillPropRaw,
    card: cardPropRaw,
    text: textPropRaw,
    counter: counterPropRaw,
    overflow: overflowPropRaw,
    media: mediaPropRaw,
    shake: shakePropRaw,
    reducedMotion: reducedMotionProp,
  },
  ref,
) {
  const config = configProp;
  const springsDials: Partial<SpringsConfig> = {
    ...config?.springs,
    ...springsPropRaw,
  };
  const pillCfg: PillConfig = {
    ...DEFAULT_CONFIG.pill,
    ...config?.pill,
    ...pillPropRaw,
  };
  const cardCfg: CardConfig = {
    ...DEFAULT_CONFIG.card,
    ...config?.card,
    ...cardPropRaw,
  };
  const textCfg: TextConfig = {
    ...DEFAULT_CONFIG.text,
    ...config?.text,
    ...textPropRaw,
  };
  const counterCfg: CounterConfig = {
    ...DEFAULT_CONFIG.counter,
    ...config?.counter,
    ...counterPropRaw,
  };
  const overflowCfg: OverflowConfig = {
    ...DEFAULT_CONFIG.overflow,
    ...config?.overflow,
    ...overflowPropRaw,
  };
  const mediaCfg: MediaConfig = {
    ...DEFAULT_CONFIG.media,
    ...config?.media,
    ...mediaPropRaw,
  };
  const shakeCfg: ShakeConfig = {
    ...DEFAULT_CONFIG.shake,
    ...config?.shake,
    ...shakePropRaw,
  };
  const labels: ComposerLabels = { ...DEFAULT_LABELS, ...labelsProp };

  const preset = springsDials.preset ?? DEFAULT_CONFIG.springs.preset;
  const presetSprings = SPRING_PRESETS[preset];
  const morphSpring = springsDials.morph ?? presetSprings.morph;
  const tilesSpring = springsDials.tiles ?? presetSprings.tiles;
  const popsSpring = springsDials.pops ?? presetSprings.pops;
  const mediaSpring = springsDials.media ?? presetSprings.media;
  const textSpring = springsDials.text ?? presetSprings.text;
  const fadeSpring = springsDials.fade ?? presetSprings.fade;

  const {
    label: pillLabelCfg,
    pillH,
    pillPad,
    btn,
    contentFadeStart,
    contentStagger,
    anchor,
    reserveSpace,
    autoFocus,
    focusDelay,
    closeOnOutside,
  } = pillCfg;
  const {
    cardW,
    cardPad,
    trayRadius,
    rowGap,
    closeSize,
    closeInset,
  } = cardCfg;
  const {
    fontSize,
    lineHeight,
    minRows,
    maxRows,
    fadeSize,
    submitShortcut,
  } = textCfg;
  const {
    maxChars: maxCharsCfg,
    warnAt,
    countAt,
    ringSize,
    ringStroke,
    countMode,
    overflowBehavior,
    highlightExcess,
  } = counterCfg;
  const {
    maxImages: maxImagesCfg,
    maxFileSizeMb,
    aspect,
    minMediaH,
    maxMediaH,
    tileGap,
    tileRadius,
    layout3,
    dropH,
    tileEnterDelay,
    tileExitMs,
    dropOpens,
  } = mediaCfg;

  const maxChars = maxCharsProp ?? maxCharsCfg;
  const maxImages = maxImagesProp ?? maxImagesCfg;
  const maxFileSize = maxFileSizeProp ?? maxFileSizeMb * 1024 * 1024;
  const maxFileSizeLabel = Math.round(maxFileSize / (1024 * 1024));
  const placeholder = placeholderProp ?? textCfg.placeholder;
  const collapsedLabel =
    collapsedLabelProp ?? pillLabelCfg ?? DEFAULT_CONFIG.pill.label;
  const resolvedCollapsedLabel =
    collapsedLabel === DEFAULT_LABELS.newPost ? labels.newPost : collapsedLabel;

  const osReducedMotion = useReducedMotion() === true;
  const [hydrated, setHydrated] = React.useState(false);
  React.useEffect(() => setHydrated(true), []);
  // Keep the first client render identical to SSR before honoring the OS setting.
  const reducedMotion = reducedMotionProp ?? (hydrated && osReducedMotion);

  const isControlledOpen = openProp !== undefined;
  const [uncontrolledOpen, setUncontrolledOpen] =
    React.useState(defaultOpen);
  const isOpen = isControlledOpen ? Boolean(openProp) : uncontrolledOpen;

  const isControlledValue = valueProp !== undefined;
  const [uncontrolledValue, setUncontrolledValue] =
    React.useState(defaultValue);
  const value = isControlledValue ? valueProp : uncontrolledValue;

  const [posting, setPosting] = React.useState(false);
  const [posted, setPosted] = React.useState(false);
  const postingRef = React.useRef(false);

  const [parentWidth, setParentWidth] = React.useState<number | null>(null);
  const [labelWidth, setLabelWidth] = React.useState(0);
  const [postLabelWidth, setPostLabelWidth] = React.useState(0);

  const rootRef = React.useRef<HTMLDivElement>(null);
  const actionRef = React.useRef<HTMLButtonElement>(null);
  const attachRef = React.useRef<HTMLButtonElement>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const sizerRef = React.useRef<HTMLDivElement>(null);
  const postSizerRef = React.useRef<HTMLSpanElement>(null);

  const [dragActive, setDragActive] = React.useState(false);
  const [counterSignal, setCounterSignal] =
    React.useState<CounterSignal | null>(null);
  const [caption, setCaption] = React.useState<{
    id: number;
    text: string;
    tone: "muted" | "danger";
  } | null>(null);
  const [announcement, setAnnouncement] = React.useState({
    seq: 0,
    text: "",
  });

  const effectCardW = Math.max(
    0,
    Math.min(cardW, parentWidth ?? cardW),
  );
  const innerW = Math.max(0, effectCardW - cardPad * 2);
  const lineH = fontSize * lineHeight;
  const minTextH = minRows * lineH;
  const maxTextH = maxRows * lineH;

  const valueRef = React.useRef(value);
  valueRef.current = value;

  const onOpenChangeRef = React.useRef(onOpenChange);
  onOpenChangeRef.current = onOpenChange;
  const onValueChangeRef = React.useRef(onValueChange);
  onValueChangeRef.current = onValueChange;
  const onPostRef = React.useRef(onPost);
  onPostRef.current = onPost;
  const onPostedRef = React.useRef(onPosted);
  onPostedRef.current = onPosted;
  const onFilesRejectedRef = React.useRef(onFilesRejected);
  onFilesRejectedRef.current = onFilesRejected;
  const lastRejectionRef = React.useRef<string | null>(null);
  const labelsRef = React.useRef(labels);
  labelsRef.current = labels;
  const limitsRef = React.useRef({
    maxChars,
    maxImages,
    maxFileSize,
    maxFileSizeLabel,
    warnAt,
    countMode,
    overflowBehavior,
  });
  limitsRef.current = {
    maxChars,
    maxImages,
    maxFileSize,
    maxFileSizeLabel,
    warnAt,
    countMode,
    overflowBehavior,
  };
  const autoFocusRef = React.useRef(autoFocus);
  autoFocusRef.current = autoFocus;
  const focusDelayRef = React.useRef(focusDelay);
  focusDelayRef.current = focusDelay;
  const mediaCfgRef = React.useRef(mediaCfg);
  mediaCfgRef.current = mediaCfg;

  const requestOpenChange = (next: boolean) => {
    if (postingRef.current) return;
    if (!isControlledOpen) setUncontrolledOpen(next);
    onOpenChangeRef.current?.(next);
  };
  const requestOpenRef = React.useRef(requestOpenChange);
  requestOpenRef.current = requestOpenChange;
  const isOpenRef = React.useRef(isOpen);
  isOpenRef.current = isOpen;

  const commitValue = (next: string) => {
    if (!isControlledValue) setUncontrolledValue(next);
    onValueChangeRef.current?.(next);
  };
  const commitValueRef = React.useRef(commitValue);
  commitValueRef.current = commitValue;

  const shownValue = value;
  const count = countChars(shownValue, countMode);
  const remainder = maxChars - count;
  const over = remainder < 0;
  const warn = !over && remainder <= warnAt;
  const counterState: CounterState = over
    ? "over"
    : warn
      ? "warn"
      : "normal";

  const pipeline = useFilePipeline({
    maxImages,
    maxFileSize,
    images: imagesProp,
    onImagesChange,
    onRejected: (rejection) => {
      const current = limitsRef.current;
      let message = labelsRef.current.upTo(current.maxImages);
      let tone: "muted" | "danger" = "muted";
      if (rejection.reason === "type") {
        message = labelsRef.current.imagesOnly;
        tone = "danger";
      } else if (rejection.reason === "size") {
        message = labelsRef.current.imageTooLarge(current.maxFileSizeLabel);
        tone = "danger";
      }
      lastRejectionRef.current = message;
      showCaptionRef.current(message, tone);
      announceRef.current(message);
      triggerShakeRef.current();
      onFilesRejectedRef.current?.(rejection);
    },
  });
  const images = pipeline.images;
  const imagesRef = React.useRef(images);
  imagesRef.current = images;
  const hasDraftWithImages = shownValue.length > 0 || images.length > 0;

  const ids = React.useId();
  const regionId = `pc-region-${ids}`;
  const counterId = `pc-counter-${ids}`;
  const reasonId = `pc-reason-${ids}`;
  const liveId = `pc-live-${ids}`;

  /* ------------------------------ measurement ----------------------------- */

  React.useLayoutEffect(() => {
    const parent = rootRef.current?.parentElement;
    if (!parent) return;
    const commit = (width: number) => {
      setParentWidth((previous) =>
        previous !== null && Math.abs(previous - width) < 0.5
          ? previous
          : width,
      );
    };
    commit(parent.clientWidth);
    const observer = new ResizeObserver(() => commit(parent.clientWidth));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);

  useMeasuredSize(sizerRef, undefined, {
    map: (element) => {
      const spans = Array.from(element.querySelectorAll("span"));
      return spans.reduce(
        (widest, span) =>
          Math.max(widest, span.getBoundingClientRect().width),
        0,
      );
    },
    onChange: (width) => {
      setLabelWidth((previous) =>
        Math.abs(previous - width) < 0.5 ? previous : width,
      );
    },
  });

  useMeasuredSize(postSizerRef, undefined, {
    map: (element) => element.getBoundingClientRect().width,
    onChange: (width) => {
      setPostLabelWidth((previous) =>
        Math.abs(previous - width) < 0.5 ? previous : width,
      );
    },
  });

  /* -------------------------------- springs ------------------------------- */

  const pillW = !posting && resolvedCollapsedLabel
    ? pillPad * 2 + btn + LABEL_GAP + labelWidth
    : pillH;
  const postW = Math.max(84, Math.ceil(postLabelWidth) + 40);

  const mediaTarget =
    images.length > 0
      ? Math.min(Math.max(innerW * aspect, minMediaH), maxMediaH)
      : isOpen && dragActive
        ? dropH
        : 0;
  const baseMediaTarget =
    images.length > 0
      ? Math.min(Math.max(innerW * aspect, minMediaH), maxMediaH)
      : 0;

  const wSource = useMotionValue(isOpen ? effectCardW : pillW);
  const openSource = useMotionValue(isOpen ? 1 : 0);
  const mediaSource = useMotionValue(mediaTarget);
  const textTarget = useMotionValue(minTextH);

  const W = useFollowValue(wSource, springOptions(morphSpring, reducedMotion));
  const openP = useFollowValue(
    openSource,
    springOptions(morphSpring, reducedMotion),
  );
  const mediaH = useFollowValue(
    mediaSource,
    springOptions(mediaSpring, reducedMotion),
  );
  const textH = useFollowValue(
    textTarget,
    springOptions(textSpring, reducedMotion),
  );

  const mountedRef = React.useRef(false);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  React.useLayoutEffect(() => {
    const widthTarget = isOpen ? effectCardW : pillW;
    wSource.set(widthTarget);
    openSource.set(isOpen ? 1 : 0);
    if (!mountedRef.current) {
      W.jump(widthTarget);
      openP.jump(isOpen ? 1 : 0);
    }
  }, [isOpen, effectCardW, pillW, wSource, openSource, W, openP]);

  const textInitRef = React.useRef(false);
  React.useLayoutEffect(() => {
    if (textInitRef.current) return;
    textInitRef.current = true;
    textH.jump(textTarget.get());
    mediaH.jump(mediaSource.get());
  }, [textH, mediaH, textTarget, mediaSource]);

  React.useEffect(() => {
    mediaSource.set(mediaTarget);
  }, [mediaTarget, mediaSource]);

  const mediaGapH = useTransform(mediaH, (value) =>
    MEDIA_GAP * clamp01(value / 24),
  );
  const mediaTop = useTransform([textH, mediaGapH], ([textValue, gapValue]: number[]) =>
    textValue + gapValue,
  );
  const contentInnerH = useTransform(
    [textH, mediaH, mediaGapH],
    ([textValue, mediaValue, gapValue]: number[]) =>
      textValue + mediaValue + gapValue + rowGap + ROW_H,
  );
  const trayH = useTransform([openP, contentInnerH], ([progress, inner]: number[]) => {
    const contentH = cardPad * 2 + inner;
    return pillH + (contentH - pillH) * progress;
  });

  const openFootprintH = React.useMemo(() => {
    const mediaFoot =
      baseMediaTarget > 0 ? baseMediaTarget + MEDIA_GAP : 0;
    return (
      cardPad * 2 + maxTextH + mediaFoot + rowGap + ROW_H
    );
  }, [cardPad, maxTextH, baseMediaTarget, rowGap]);

  /* -------------------------------- content ------------------------------- */

  const contentBase = useTransform(openP, (value) =>
    smoothstep(contentFadeStart, 1, value),
  );
  const fadeLayer0 = useMotionValue(isOpen ? 1 : 0);
  const fadeLayer1 = useMotionValue(isOpen ? 1 : 0);
  const fadeLayer2 = useMotionValue(isOpen ? 1 : 0);
  React.useEffect(() => {
    const layers = [fadeLayer0, fadeLayer1, fadeLayer2];
    const controls = layers.map((layer, index) =>
      animate(layer, isOpen ? 1 : 0, {
        duration: reducedMotion ? 0.12 : 0.22,
        ease: EASE,
        delay: isOpen && !reducedMotion ? (contentStagger * index) / 1000 : 0,
      }),
    );
    return () => controls.forEach((control) => control.stop());
  }, [isOpen, contentStagger, reducedMotion, fadeLayer0, fadeLayer1, fadeLayer2]);

  const block0 = useTransform(
    [contentBase, fadeLayer0],
    ([base, layer]: number[]) => base * layer,
  );
  const block1 = useTransform(
    [contentBase, fadeLayer1],
    ([base, layer]: number[]) => base * layer,
  );
  const block2 = useTransform(
    [contentBase, fadeLayer2],
    ([base, layer]: number[]) => base * layer,
  );
  const rise0 = useTransform(block0, (value) => (1 - value) * 6);
  const rise1 = useTransform(block1, (value) => (1 - value) * 6);
  const rise2 = useTransform(block2, (value) => (1 - value) * 6);

  const contentVisibility = useTransform(openP, (value) =>
    value > 0.001 ? "visible" : "hidden",
  );

  /* -------------------------------- buttons ------------------------------- */

  // Closed, the plus sits in the middle of the pill (a centred pill grows
  // symmetrically, so its left edge would leave the plus behind); opening, it
  // travels from there to the Post slot. Without this the plus looks pinned to
  // the card's top-left corner while the tray expands around it.
  const actionX = useTransform([W, openP], ([width, progress]: number[]) =>
    lerp(
      anchor === "center"
        ? (width - pillW) / 2 + pillPad
        : pillPad,
      width - cardPad - postW,
      progress,
    ),
  );
  const actionY = useTransform(
    [contentInnerH, openP],
    ([inner, progress]: number[]) =>
      lerp((pillH - btn) / 2, cardPad + inner - ROW_H, progress),
  );
  const actionWidth = useTransform(openP, (progress) =>
    lerp(btn, postW, progress),
  );
  const actionHeight = useTransform(openP, (progress) =>
    lerp(btn, ROW_H, progress),
  );
  const closeX = useTransform(W, (width) => width - closeInset - closeSize);
  const closeOpacity = useTransform(openP, (progress) =>
    smoothstep(0.5, 0.92, progress),
  );
  const closeScale = useTransform(closeOpacity, (value) => 0.9 + 0.1 * value);
  const labelOpacity = useTransform(openP, (progress) =>
    clamp01(1 - smoothstep(0.04, 0.3, progress)),
  );
  // Reveal the counter only after the action has cleared its slot, so the
  // arriving Post pill never sweeps over the ring.
  const counterReveal = useTransform(openP, (progress) =>
    smoothstep(0.95, 1, progress),
  );
  const actionDisabled = useMotionValue(0);
  // The + stays solid in flight and dims only as it lands as the disabled Post.
  const actionOpacity = useTransform(
    [openP, actionDisabled],
    ([progress, disabled]: number[]) =>
      1 - 0.6 * disabled * smoothstep(0.55, 0.9, progress),
  );

  const [dotVisible, setDotVisible] = React.useState(
    () => !isOpen && hasDraftWithImages,
  );
  const dotVisibleRef = React.useRef(dotVisible);
  dotVisibleRef.current = dotVisible;
  React.useEffect(() => {
    if (isOpen) {
      setDotVisible(false);
    } else if (openP.get() < 0.04) {
      setDotVisible(hasDraftWithImages);
    }
  }, [isOpen, hasDraftWithImages, openP]);
  useMotionValueEvent(openP, "change", (value) => {
    let next = dotVisibleRef.current;
    if (value < 0.04) next = hasDraftWithImages;
    else if (value > 0.2) next = false;
    if (next !== dotVisibleRef.current) {
      dotVisibleRef.current = next;
      setDotVisible(next);
    }
  });
  const dotSource = useMotionValue(dotVisible ? 1 : 0);
  React.useEffect(() => {
    dotSource.set(dotVisible ? 1 : 0);
  }, [dotVisible, dotSource]);
  const dotScale = useFollowValue(
    dotSource,
    springOptions(popsSpring, reducedMotion),
  );
  const dotOpacity = useTransform(dotScale, (value) => clamp01(value));

  /* --------------------------------- shake -------------------------------- */

  const shakeX = useMotionValue(0);
  const nudgeY = useMotionValue(0);
  const flashOpacity = useMotionValue(0);
  const shakeControls = React.useRef<{ stop: () => void } | null>(null);
  const nudgeControls = React.useRef<{ stop: () => void } | null>(null);
  const flashControls = React.useRef<{ stop: () => void } | null>(null);

  const triggerShake = () => {
    if (reducedMotion) {
      flashControls.current?.stop();
      flashOpacity.set(0.16);
      flashControls.current = animate(flashOpacity, 0, {
        duration: 0.2,
        ease: "easeOut",
      });
      return;
    }
    shakeControls.current?.stop();
    const amount = shakeCfg.amount;
    if (amount <= 0) return;
    shakeControls.current = animate(
      shakeX,
      [0, -1, 1, -0.75, 0.75, -0.375, 0.375, 0].map(
        (value) => value * amount,
      ),
      { duration: shakeCfg.ms / 1000, ease: "easeInOut" },
    );
  };
  const triggerShakeRef = React.useRef(triggerShake);
  triggerShakeRef.current = triggerShake;

  const triggerNudge = () => {
    if (reducedMotion || overflowCfg.cardNudge <= 0) return;
    nudgeControls.current?.stop();
    nudgeY.set(0);
    nudgeControls.current = animate(nudgeY, [0, -overflowCfg.cardNudge, 0], {
      duration: 0.28,
      ease: EASE,
    });
  };
  const triggerNudgeRef = React.useRef(triggerNudge);
  triggerNudgeRef.current = triggerNudge;

  React.useEffect(() => {
    return () => {
      shakeControls.current?.stop();
      nudgeControls.current?.stop();
      flashControls.current?.stop();
    };
  }, []);

  /* ------------------------------ announcements ---------------------------- */

  const captionTimer = React.useRef<number | null>(null);
  const captionSeq = React.useRef(0);
  const captionMsRef = React.useRef(shakeCfg.captionMs);
  captionMsRef.current = shakeCfg.captionMs;

  const showCaption = (
    text: string,
    tone: "muted" | "danger" = "muted",
    sticky = false,
  ) => {
    if (captionTimer.current !== null) {
      window.clearTimeout(captionTimer.current);
      captionTimer.current = null;
    }
    captionSeq.current += 1;
    setCaption({ id: captionSeq.current, text, tone });
    if (sticky) return;
    captionTimer.current = window.setTimeout(() => {
      captionTimer.current = null;
      setCaption(null);
    }, captionMsRef.current);
  };
  const showCaptionRef = React.useRef(showCaption);
  showCaptionRef.current = showCaption;

  const announceTimer = React.useRef<number | null>(null);
  const announceQueue = React.useRef<string | null>(null);
  const announce = (text: string) => {
    announceQueue.current = text;
    if (announceTimer.current !== null) return;
    announceTimer.current = window.setTimeout(() => {
      announceTimer.current = null;
      const next = announceQueue.current;
      announceQueue.current = null;
      if (next) {
        setAnnouncement((previous) => ({
          seq: previous.seq + 1,
          text: next,
        }));
      }
    }, 300);
  };
  const announceRef = React.useRef(announce);
  announceRef.current = announce;

  React.useEffect(() => {
    return () => {
      if (captionTimer.current !== null) {
        window.clearTimeout(captionTimer.current);
      }
      if (announceTimer.current !== null) {
        window.clearTimeout(announceTimer.current);
      }
    };
  }, []);

  /* -------------------------------- counter -------------------------------- */

  const cooldownAt = React.useRef(0);
  const signalSeq = React.useRef(0);
  const triggerCounter = (kind: CounterSignal["kind"]) => {
    const now = performance.now();
    if (kind === "over" || kind === "over-first") {
      if (now - cooldownAt.current < overflowCfg.cooldownMs) return;
      cooldownAt.current = now;
    }
    signalSeq.current += 1;
    setCounterSignal({ seq: signalSeq.current, kind });
  };
  const triggerCounterRef = React.useRef(triggerCounter);
  triggerCounterRef.current = triggerCounter;

  const handleValueChange = (next: string, composing: boolean) => {
    const limits = limitsRef.current;
    const previousCount = countChars(
      valueRef.current,
      limits.countMode,
    );
    const requestedCount = countChars(next, limits.countMode);

    if (composing) {
      commitValueRef.current(next);
      return;
    }

    let finalValue = next;
    let rejected = false;
    if (limits.overflowBehavior === "block" && requestedCount > limits.maxChars) {
      finalValue = next.slice(
        0,
        splitAt(next, limits.maxChars, limits.countMode),
      );
      rejected = true;
    }

    const finalCount = countChars(finalValue, limits.countMode);
    const previousRemaining = limits.maxChars - previousCount;
    const finalRemaining = limits.maxChars - finalCount;

    commitValueRef.current(finalValue);

    if (rejected || finalRemaining < 0) {
      const firstCrossing = previousRemaining >= 0 && finalRemaining < 0;
      triggerCounterRef.current(firstCrossing ? "over-first" : "over");
      if (firstCrossing) {
        triggerNudgeRef.current();
        announceRef.current(
          labelsRef.current.overLimit(Math.max(0, -finalRemaining)),
        );
      }
    } else if (previousRemaining < 0 && finalRemaining >= 0) {
      triggerCounterRef.current("back");
    } else if (
      previousRemaining > limits.warnAt &&
      finalRemaining <= limits.warnAt
    ) {
      triggerCounterRef.current("warn");
    }

    if (
      finalRemaining >= 0 &&
      finalRemaining < previousRemaining &&
      (finalRemaining === 20 || finalRemaining === 10 || finalRemaining === 0)
    ) {
      announceRef.current(labelsRef.current.charactersLeft(finalRemaining));
    }
  };
  const handleValueChangeRef = React.useRef(handleValueChange);
  handleValueChangeRef.current = handleValueChange;

  /* --------------------------------- files --------------------------------- */

  const addFiles = (files: File[]) => {
    if (postingRef.current) return;
    lastRejectionRef.current = null;
    const result = pipeline.addFiles(files);
    if (result.accepted.length > 0) {
      const total = imagesRef.current.length + result.accepted.length;
      const added = labelsRef.current.imageAdded(
        total,
        limitsRef.current.maxImages,
      );
      const note = lastRejectionRef.current;
      announceRef.current(note ? `${added}. ${note}` : added);
    }
  };
  const addFilesRef = React.useRef(addFiles);
  addFilesRef.current = addFiles;

  const removeImage = (id: string) => {
    if (postingRef.current) return;
    pipeline.remove(id);
    announceRef.current(
      labelsRef.current.imageRemoved(
        Math.max(0, imagesRef.current.length - 1),
        limitsRef.current.maxImages,
      ),
    );
  };
  const removeImageRef = React.useRef(removeImage);
  removeImageRef.current = removeImage;

  /* ---------------------------------- post --------------------------------- */

  const remainderRef = React.useRef(remainder);
  remainderRef.current = remainder;

  const canPost =
    !posting &&
    !over &&
    (shownValue.trim().length > 0 || images.length > 0);

  React.useEffect(() => {
    actionDisabled.set(isOpen && !posting && !canPost ? 1 : 0);
  }, [isOpen, posting, canPost, actionDisabled]);

  const disabledReason = posting
    ? labels.posting
    : over
      ? labels.overBy(Math.max(0, -remainder))
      : shownValue.trim().length === 0 && images.length === 0
        ? labels.empty
        : null;

  const post = async () => {
    if (postingRef.current) return;
    if (over) {
      cue("error", { emphasis: "subtle" });
      triggerShakeRef.current();
      triggerCounterRef.current("over");
      showCaptionRef.current(
        labelsRef.current.overBy(Math.max(0, -remainderRef.current)),
        "danger",
      );
      return;
    }
    const currentValue = valueRef.current;
    const currentImages = imagesRef.current;
    if (
      currentValue.trim().length === 0 &&
      currentImages.length === 0
    ) {
      return;
    }

    cue("tap");
    requestOpenRef.current(false);
    postingRef.current = true;
    setPosting(true);
    announceRef.current(labelsRef.current.posting);

    const started = performance.now();
    let ok = false;
    try {
      await onPostRef.current?.({
        text: currentValue,
        images: currentImages.map((image) => image.file),
      });
      ok = true;
    } catch {
      ok = false;
    }

    if (!mountedRef.current) return;
    if (ok) {
      await new Promise(resolve => setTimeout(resolve, Math.max(0, 500 - (performance.now() - started))));
      if (!mountedRef.current) return;
      cue("success");
      setPosted(true);
      commitValueRef.current("");
      pipeline.reset();
      announceRef.current(labelsRef.current.posted);
      onPostedRef.current?.();
      await new Promise(resolve => setTimeout(resolve, 1200));
      if (!mountedRef.current) return;
      setPosted(false);
    } else {
      postingRef.current = false;
      cue("error");
      requestOpenRef.current(true);
      triggerShakeRef.current();
      showCaptionRef.current(labelsRef.current.couldntPost, "danger");
      announceRef.current(labelsRef.current.couldntPost);
    }
    postingRef.current = false;
    setPosting(false);
  };
  const postRef = React.useRef(post);
  postRef.current = post;

  const handlePostClick = () => {
    if (postingRef.current) return;
    if (over) {
      triggerShakeRef.current();
      triggerCounterRef.current("over");
      showCaptionRef.current(
        labelsRef.current.overBy(Math.max(0, -remainderRef.current)),
        "danger",
      );
      return;
    }
    if (!canPost) return;
    void postRef.current();
  };

  /* --------------------------------- focus --------------------------------- */

  const focusTimer = React.useRef<number | null>(null);
  const focusQueued = React.useRef(false);

  const focusTextarea = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    element.scrollTop = element.scrollHeight;
    const end = element.value.length;
    try {
      element.setSelectionRange(end, end);
    } catch {
      // Some browsers refuse selection updates on non-visible fields.
    }
  };

  useMotionValueEvent(openP, "change", (value) => {
    if (value < 0.2) focusQueued.current = false;
    if (value < 0.55 || focusQueued.current) return;
    focusQueued.current = true;
    if (!autoFocusRef.current) return;
    if (focusTimer.current !== null) {
      window.clearTimeout(focusTimer.current);
    }
    focusTimer.current = window.setTimeout(() => {
      focusTimer.current = null;
      focusTextarea();
    }, focusDelayRef.current);
  });

  React.useEffect(() => {
    return () => {
      if (focusTimer.current !== null) window.clearTimeout(focusTimer.current);
    };
  }, []);

  /* ------------------------------- interaction ------------------------------ */

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      requestOpenRef.current(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const wasOpenRef = React.useRef(isOpen);
  React.useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      return;
    }
    if (!wasOpenRef.current) return;
    wasOpenRef.current = false;
    const active = document.activeElement;
    if (
      !active ||
      active === document.body ||
      rootRef.current?.contains(active)
    ) {
      actionRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen || closeOnOutside === "never") return;
    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      const target = event.target;
      if (!root || !(target instanceof Node)) return;
      if (root.contains(target)) return;
      if (
        target instanceof Element &&
        target.closest("[data-pc-ignore-outside]")
      ) {
        return;
      }
      if (closeOnOutside === "when-empty" && hasDraftWithImages) return;
      requestOpenRef.current(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () =>
      document.removeEventListener("pointerdown", onPointerDown, true);
  }, [isOpen, closeOnOutside, hasDraftWithImages]);

  const dragDepth = React.useRef(0);
  const dropOpenTimer = React.useRef<number | null>(null);
  const clearDropTimer = () => {
    if (dropOpenTimer.current !== null) {
      window.clearTimeout(dropOpenTimer.current);
      dropOpenTimer.current = null;
    }
  };

  const hasFiles = (transfer: DataTransfer | null) => {
    if (!transfer) return false;
    return Array.from(transfer.types).includes("Files");
  };

  const handleDragEnter = (event: React.DragEvent) => {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragActive(true);
    if (!isOpen) {
      if (dropOpens && dropOpenTimer.current === null) {
        dropOpenTimer.current = window.setTimeout(() => {
          dropOpenTimer.current = null;
          if (dragDepth.current > 0) requestOpenRef.current(true);
        }, 400);
      }
    }
  };

  const handleDragOver = (event: React.DragEvent) => {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
  };

  const handleDragLeave = (event: React.DragEvent) => {
    if (!hasFiles(event.dataTransfer)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) {
      setDragActive(false);
      clearDropTimer();
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    if (!hasFiles(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    clearDropTimer();
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) addFilesRef.current(files);
  };

  React.useEffect(() => {
    const onWindowLeave = (event: DragEvent) => {
      if (event.relatedTarget) return;
      dragDepth.current = 0;
      setDragActive(false);
      clearDropTimer();
    };
    window.addEventListener("dragleave", onWindowLeave);
    return () => window.removeEventListener("dragleave", onWindowLeave);
  }, []);

  React.useEffect(() => {
    return () => clearDropTimer();
  }, []);

  /* ------------------------------ imperative API ---------------------------- */

  React.useImperativeHandle(
    ref,
    () => ({
      open: () => requestOpenRef.current(true),
      close: () => requestOpenRef.current(false),
      focus: () => {
        if (isOpenRef.current) {
          focusTextarea();
        } else {
          requestOpenRef.current(true);
        }
      },
      addFiles: (files) => addFilesRef.current(Array.from(files)),
      reset: () => {
        commitValueRef.current("");
        pipeline.reset();
        requestOpenRef.current(false);
      },
      post: () => void postRef.current(),
    }),
    [pipeline],
  );

  /* --------------------------------- render -------------------------------- */

  const validCut = over ? splitAt(shownValue, maxChars, countMode) : shownValue.length;
  const validText = over ? shownValue.slice(0, validCut) : shownValue;
  const excessText = over ? shownValue.slice(validCut) : "";

  const visualCaption =
    caption ??
    (over
      ? {
          id: -1,
          text: labels.overBy(Math.max(0, -remainder)),
          tone: "danger" as const,
        }
      : null);

  const sizerLabels = [resolvedCollapsedLabel];

  return (
    <motion.div
      ref={rootRef}
      data-pc-root
      data-open={isOpen ? "true" : "false"}
      data-posting={posting ? "true" : "false"}
      className={cn("pc-root relative", TOKEN_CLASSES, className)}
      style={{
        width: effectCardW,
        height: reserveSpace ? openFootprintH : trayH,
      }}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <style>{COMPONENT_CSS}</style>

      <motion.div
        className="absolute inset-0"
        style={{ x: shakeX, y: nudgeY }}
      >
        <motion.div
          data-pc-tray
          className="absolute top-0 overflow-hidden bg-[var(--pc-card)]"
          style={{
            width: W,
            height: trayH,
            borderRadius: trayRadius,
            x: 0,
            ...(anchor === "center"
              ? { left: 0, right: 0, marginInline: "auto" }
              : { left: 0 }),
          }}
        >
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{ background: "var(--pc-danger)", opacity: flashOpacity }}
          />

          {/* The field pan inside the tray, exactly as the signature pad nests
              its pad: one --lib-inset in from the shell, radius stepped down by
              the same amount. It fades in with the card, so the closed pill
              stays a single pan. */}
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute bg-[var(--pc-pan)]"
            style={{
              inset: PAN_INSET,
              borderRadius: Math.max(0, trayRadius - PAN_INSET),
              opacity: openP,
            }}
          />

          <motion.div
            className="absolute top-0 flex items-center"
            style={{
              left: pillPad + btn + LABEL_GAP,
              height: pillH,
              opacity: posting ? 0 : labelOpacity,
            }}
          >
            <span className="block whitespace-nowrap text-[14px] font-medium leading-[20px] text-[var(--pc-ink)]">
              {resolvedCollapsedLabel}
            </span>
          </motion.div>

          <motion.div
            id={regionId}
            role="group"
            aria-label={labels.compose}
            inert={!isOpen}
            className="absolute"
            style={{
              left: cardPad,
              top: cardPad,
              width: innerW,
              height: contentInnerH,
              visibility: contentVisibility,
            }}
          >
            <motion.div
              className="absolute left-0 top-0 w-full"
              style={{ opacity: block0, y: rise0 }}
            >
              <ComposerTextarea
                value={shownValue}
                onChange={(next, composing) => {
                  // Typing: soft keys, a different one for deleting.
                  if (!composing) cue("type", { key: next.length < shownValue.length ? "delete" : "printable" });
                  handleValueChangeRef.current(next, composing);
                }}
                textareaRef={textareaRef}
                textTarget={textTarget}
                textH={textH}
                fontSize={fontSize}
                lineHeight={lineHeight}
                minRows={minRows}
                maxRows={maxRows}
                fadeSize={fadeSize}
                fadeSpring={fadeSpring}
                closeSize={closeSize}
                placeholder={placeholder}
                ariaLabel={labels.textareaLabel}
                describedBy={counterId}
                invalid={over}
                readOnly={posting}
                submitShortcut={submitShortcut}
                onSubmitShortcut={() => void postRef.current()}
                onPasteFiles={(files) => addFilesRef.current(files)}
                excessive={over}
                validText={validText}
                excessText={excessText}
                highlightExcess={highlightExcess}
                countMode={countMode}
                reducedMotion={reducedMotion}
              />
            </motion.div>

            <motion.div
              className="absolute left-0 w-full"
              style={{ top: mediaTop, opacity: block1, y: rise1 }}
            >
              <MediaGrid
                images={images}
                pendingIds={pipeline.pendingIds}
                mediaH={mediaH}
                width={innerW}
                rectH={mediaTarget}
                gap={tileGap}
                tileRadius={tileRadius}
                layout3={layout3}
                tileSpring={tilesSpring}
                tileEnterDelay={tileEnterDelay}
                tileExitMs={tileExitMs}
                disabled={posting}
                dragActive={isOpen && dragActive}
                maxImages={maxImages}
                reducedMotion={reducedMotion}
                attachedLabel={labels.attachedImages}
                removeLabel={labels.removeImage}
                dropZoneLabel={labels.dropZone}
                addToPostLabel={labels.addToPost}
                limitReachedLabel={labels.limitReached}
                attachButtonRef={attachRef}
                onRemove={(id) => removeImageRef.current(id)}
              />
            </motion.div>

            <motion.div
              className="absolute inset-x-0 bottom-0 flex items-center gap-3"
              style={{ height: ROW_H, opacity: block2, y: rise2 }}
            >
              <FileInput
                value={NO_FILES}
                onValueChange={(files) => {
                  if (files.length > 0) { cue("success", { emphasis: "subtle" }); addFilesRef.current(files); }
                }}
                accept={accept}
                multiple
                className="contents"
              >
              <FileInputTrigger
                ref={attachRef}
                aria-label={labels.addImages}
                aria-disabled={
                  posting || images.length >= maxImages || undefined
                }
                onClick={(event) => {
                  // Blocked: skip the picker and explain instead.
                  if (postingRef.current) {
                    event.preventDefault();
                    return;
                  }
                  if (images.length >= maxImages) {
                    event.preventDefault();
                    triggerShakeRef.current();
                    showCaptionRef.current(labels.upTo(maxImages), "muted");
                  }
                }}
                className="pc-attach flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[var(--pc-control)] text-[var(--pc-ink)]"
                style={{
                  opacity: posting || images.length >= maxImages ? 0.5 : 1,
                }}
              >
                <ImagePlus size={17} strokeWidth={1.75} />
              </FileInputTrigger>
              </FileInput>

              <div className="min-w-0 flex-1 overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  {visualCaption ? (
                    <motion.span
                      key={visualCaption.id}
                      data-pc-caption
                      className={cn(
                        "block truncate text-[13px] leading-[18px]",
                        visualCaption.tone === "danger"
                          ? "text-[var(--pc-danger)]"
                          : "text-[var(--pc-caption)]",
                      )}
                      initial={
                        reducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, y: 8, filter: "blur(3px)" }
                      }
                      animate={
                        reducedMotion
                          ? { opacity: 1, transition: { duration: 0.12 } }
                          : {
                              opacity: 1,
                              y: 0,
                              filter: "blur(0px)",
                              transition: { duration: 0.18, ease: EASE },
                            }
                      }
                      exit={
                        reducedMotion
                          ? { opacity: 0, transition: { duration: 0.12 } }
                          : {
                              opacity: 0,
                              y: -8,
                              filter: "blur(3px)",
                              transition: { duration: 0.14, ease: EASE },
                            }
                      }
                    >
                      {visualCaption.text}
                    </motion.span>
                  ) : null}
                </AnimatePresence>
              </div>

              <motion.div className="shrink-0" style={{ opacity: counterReveal }}>
                <CharCounter
                  count={count}
                  max={maxChars}
                  countAt={countAt}
                  ringSize={ringSize}
                  ringStroke={ringStroke}
                  state={counterState}
                  signal={counterSignal}
                  pops={popsSpring}
                  popScale={overflowCfg.popScale}
                  numberShakePx={overflowCfg.numberShake}
                  halo={overflowCfg.halo}
                  reducedMotion={reducedMotion}
                  describedById={counterId}
                  remainingLabel={(value) =>
                    value < 0
                      ? labels.charactersOver(-value)
                      : labels.charactersLeft(value)
                  }
                  overLabel={(value) => labels.charactersOver(value)}
                />
              </motion.div>

              <div
                aria-hidden="true"
                data-pc-post-slot
                className="shrink-0"
                style={{ width: postW, height: ROW_H }}
              />
            </motion.div>
          </motion.div>
        </motion.div>

        <motion.div
          className="pointer-events-none absolute top-0"
          style={{
            width: W,
            ...(anchor === "center"
              ? { left: 0, right: 0, marginInline: "auto" }
              : { left: 0 }),
          }}
        >
        <motion.div
          aria-hidden="true"
          className="pc-hit absolute left-0 top-0 cursor-pointer"
          style={{
            width: "100%",
            height: pillH,
            pointerEvents: isOpen ? "none" : "auto",
          }}
          onClick={() => {
            if (!isOpen && !postingRef.current) { cue("open"); requestOpenRef.current(true); }
          }}
        />

        <Button
          data-pc-close
          aria-label={labels.close}
          inert={!isOpen}
          aria-disabled={posting || undefined}
          tabIndex={isOpen ? 0 : -1}
          onClick={(event) => {
            event.stopPropagation();
            if (postingRef.current) return;
            cue("close");
            requestOpenRef.current(false);
            actionRef.current?.focus({ preventScroll: true });
          }}
          className="pc-close pointer-events-auto absolute left-0 top-0 z-10 flex cursor-pointer items-center justify-center rounded-full"
          render={<motion.button style={{
            width: closeSize,
            height: closeSize,
            x: closeX,
            y: closeInset,
            opacity: closeOpacity,
            scale: closeScale,
            pointerEvents: isOpen ? "auto" : "none",
            cursor: posting ? "default" : "pointer",
          }} />}
        >
          <X size={16} strokeWidth={1.75} />
        </Button>

        <Button
          ref={actionRef}
          data-pc-action
          aria-expanded={isOpen ? undefined : false}
          aria-controls={isOpen ? undefined : regionId}
          aria-label={
            posted ? labels.posted : posting ? labels.posting : isOpen ? labels.post : labels.newPost
          }
          aria-disabled={posting || (isOpen && !canPost) || undefined}
          aria-describedby={isOpen && !canPost ? reasonId : undefined}
          data-posted={posted || undefined}
          aria-busy={(posting && !posted) || undefined}
          onClick={(event) => {
            event.stopPropagation();
            if (!isOpen) {
              cue("open");
              requestOpenRef.current(true);
              return;
            }
            handlePostClick();
          }}
          className="pc-circle pc-post pointer-events-auto absolute left-0 top-0 z-10 flex cursor-pointer items-center justify-center overflow-hidden rounded-full bg-[var(--pc-strong)] text-[15px] font-semibold text-[var(--pc-on-strong)]"
          render={<motion.button whileTap={
            isOpen && canPost && !posting && !reducedMotion
              ? { scale: 0.96 }
              : undefined
          } transition={{ type: "spring", ...popsSpring }} style={{
            width: actionWidth,
            height: actionHeight,
            x: actionX,
            y: actionY,
            opacity: actionOpacity,
            cursor: posting ? "default" : undefined,
          }} />}
        >
          <AnimatePresence>
            {posted && (
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute aspect-square w-full rounded-full"
                style={{
                  background: "linear-gradient(155deg, color-mix(in srgb, var(--pc-success), white 11%), var(--pc-success) 55%, color-mix(in srgb, var(--pc-success), black 8%))",
                }}
                initial={{ scale: reducedMotion ? 1 : 0, opacity: reducedMotion ? 0 : 1 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={reducedMotion ? { opacity: 0 } : { scale: 0 }}
                transition={{ duration: reducedMotion ? 0.1 : 0.28, ease: EASE }}
              />
            )}
          </AnimatePresence>
          <AnimatePresence initial={false}>
            <motion.span
              key={posted ? "success" : posting ? "progress" : isOpen ? "label" : "plus"}
              aria-hidden="true"
              className="absolute inset-0 grid place-items-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.18, ease: "easeInOut" }}
            >
              {posted ? <Check size={18} strokeWidth={2.4} /> : posting ? (
                <svg width="18" height="18" viewBox="0 0 20 20" className={reducedMotion ? undefined : "animate-spin"}>
                  <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" opacity=".22" />
                  <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeDasharray="17 44" />
                </svg>
              ) : isOpen ? labels.post : <Plus size={18} strokeWidth={1.75} />}
            </motion.span>
          </AnimatePresence>
        </Button>

        <motion.div
          aria-hidden="true"
          data-pc-dot
          className="absolute z-20 rounded-full bg-[var(--pc-strong)]"
          style={{
            left: pillPad + btn - 6,
            top: (pillH - btn) / 2 - 2,
            width: 8,
            height: 8,
            scale: dotScale,
            opacity: dotOpacity,
          }}
        />
        </motion.div>
      </motion.div>


      <div
        ref={sizerRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 text-[14px] font-medium"
      >
        {sizerLabels.map((label, index) => (
          <span key={index} className="block whitespace-nowrap">
            {label || "\u00a0"}
          </span>
        ))}
      </div>

      <span
        ref={postSizerRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap text-[15px] font-semibold"
      >
        {labels.post}
      </span>

      <span id={reasonId} className="sr-only">
        {disabledReason ?? ""}
      </span>
      <div
        id={liveId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {announcement.text ? (
          <span key={announcement.seq}>{announcement.text}</span>
        ) : null}
      </div>
    </motion.div>
  );
});

PostComposer.displayName = "PostComposer";

export default PostComposer;
