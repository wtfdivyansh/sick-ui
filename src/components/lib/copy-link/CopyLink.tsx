"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import { flushSync } from "react-dom";
import {
  animate,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls,
  type MotionValue,
} from "motion/react";
import { cn } from "../../../lib/utils";
import {
  DEFAULT_DIALS,
  LABEL_FONT,
  type CopyLinkDials,
  type CopyLinkLabels,
  type CopyStatus,
} from "./config";
import { CopyPill } from "./CopyPill";
import { CursorSequence } from "./CursorSequence";
import { LinkSelection, type LinkSelectionHandle } from "./LinkSelection";
import { LiquidLayer } from "./LiquidLayer";
import { useTextWidths } from "./useTextWidths";

export type CopyLinkHandle = {
  copy: () => void;
  reset: () => void;
};

export type CopyLinkProps = Partial<CopyLinkDials> & {
  href: string;
  display?: string;
  copyValue?: string;
  labels?: Partial<CopyLinkLabels>;
  onCopy?: (value: string) => void;
  onCopyError?: (error: unknown) => void;
  onReset?: () => void;
  className?: string;
};

const COPY_LINK_CSS = `
/* The library's pan stack, not a palette of its own: a tray pan holding a pad
   for the link and a field pan for the copy pill, every tone derived from
   --lib-* (with the design.md values as fallbacks outside the library). */
:root {
  --cl-ink: var(--lib-ink, #171717);
  --cl-tray: var(--lib-tray, #e8e8ea);
  --cl-field: var(--lib-field, #ffffff);
  --cl-pad: var(--lib-pad, #ffffff);

  --cl-page: var(--ground, #f2f2f3);
  --cl-text: var(--cl-ink);
  --cl-muted: var(--lib-muted, #6b6b72);
  --cl-icon: var(--cl-muted);
  --cl-cursor: var(--cl-ink);
  --cl-link-bg: var(--cl-pad);
  --cl-pill: var(--cl-field);
  --cl-pill-hover: color-mix(in srgb, var(--cl-ink) 4%, var(--cl-field));
  --cl-liquid: var(--cl-ink);
  --cl-liquid-ink: var(--cl-field);
  --cl-selection-accent: color-mix(in srgb, var(--cl-ink) 20%, transparent);
  --cl-selection-neutral: color-mix(in srgb, var(--cl-ink) 12%, transparent);
  --cl-focus: var(
    --focus-ring,
    color-mix(in srgb, var(--cl-ink) 28%, transparent)
  );
}
.dark, [data-theme="dark"] {
  --cl-ink: var(--lib-ink, #ededed);
  --cl-tray: var(--lib-tray, #1b1b1e);
  --cl-field: var(--lib-field, #26262a);
  --cl-pad: var(--lib-pad, #111113);
}
.cl-root { color-scheme: light; }
.dark .cl-root, [data-theme="dark"] .cl-root { color-scheme: dark; }
.cl-pill {
  appearance: none;
  border: 0;
  background: var(--cl-pill);
  transition: background-color 160ms cubic-bezier(0.16, 1, 0.3, 1);
}
.cl-pill:hover { background: var(--cl-pill-hover); }
.cl-pill:focus-visible {
  background: var(--cl-pill-hover);
  outline: 2px solid var(--cl-focus);
  outline-offset: 2px;
}
.cl-pill:focus-visible .cl-glyph-scale { transform: scale(1.06); }
.cl-pill::after {
  content: "";
  position: absolute;
  inset: -4px;
}
.cl-glyph-scale {
  transition: transform 160ms cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: center;
}
.cl-link {
  color: var(--cl-text);
  text-decoration: none;
  outline: none;
  border-radius: 12px;
}
.cl-link:focus-visible {
  outline: 2px solid var(--cl-focus);
  outline-offset: 2px;
}
@media (forced-colors: active) {
  .cl-pill:focus-visible,
  .cl-link:focus-visible {
    outline: 2px solid CanvasText;
    outline-offset: 2px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .cl-pill, .cl-glyph-scale { transition-duration: 0.01ms !important; }
}
`;

/**
 * The link reads as one span per character so the highlight can wave across
 * them; `whitespace-pre` keeps spaces from collapsing inside the inline blocks.
 */
function LinkChars({ text }: { text: string }) {
  return (
    <>
      {Array.from(text).map((char, index) => (
        <span
          key={index}
          data-cl-char
          className="inline-block whitespace-pre"
        >
          {char}
        </span>
      ))}
    </>
  );
}

function useElementWidth(
  ref: React.RefObject<HTMLElement | null>,
  fallback: number,
) {
  const [width, setWidth] = React.useState(fallback);

  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(el.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return width;
}

function useAnimatedSize(
  target: number,
  ready: boolean,
  reduced: boolean,
  stiffness: number,
  damping: number,
  mass: number,
) {
  const value = useMotionValue(0);
  const initialized = React.useRef(false);

  React.useLayoutEffect(() => {
    if (!ready) return;
    if (!initialized.current) {
      initialized.current = true;
      value.jump(target);
      return;
    }
    const control = reduced
      ? animate(value, target, { duration: 0.12, ease: [0.16, 1, 0.3, 1] })
      : animate(value, target, { type: "spring", stiffness, damping, mass });
    return () => control.stop();
  }, [target, ready, reduced, stiffness, damping, mass, value]);

  return value;
}

function useCombinedWidth(
  iconSlot: MotionValue<number>,
  labelBox: MotionValue<number>,
  padX: number,
) {
  const width = useMotionValue(0);

  React.useLayoutEffect(() => {
    const sync = () => width.set(2 * padX + iconSlot.get() + labelBox.get());
    sync();
    const stopIcon = iconSlot.on("change", sync);
    const stopLabel = labelBox.on("change", sync);
    return () => {
      stopIcon();
      stopLabel();
    };
  }, [iconSlot, labelBox, padX, width]);

  return width;
}

function copyWithTextarea(text: string) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  document.body.removeChild(textarea);
  if (!copied) throw new Error("Clipboard copy was rejected");
}

function writeToClipboard(text: string): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      return navigator.clipboard.writeText(text).catch(() => {
        copyWithTextarea(text);
      });
    } catch (error) {
      try {
        copyWithTextarea(text);
        return Promise.resolve();
      } catch {
        return Promise.reject(error);
      }
    }
  }
  try {
    copyWithTextarea(text);
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
}

export const CopyLink = React.forwardRef<CopyLinkHandle, CopyLinkProps>(
  function CopyLink(props, ref) {
    const {
      href,
      display,
      copyValue,
      labels: labelsProp,
      onCopy,
      onCopyError,
      onReset,
      className,
      ...dialOverrides
    } = props;

    const dials: CopyLinkDials = { ...DEFAULT_DIALS, ...dialOverrides };
    // The tray's inner box. The link pan and the copy pill both fill it, so the
    // tray height and radius dials move everything inside the tray with them.
    const trayInnerHeight = Math.max(0, dials.trayHeight - dials.trayPad * 2);
    const trayInnerRadius = Math.min(
      trayInnerHeight / 2,
      Math.max(0, dials.trayRadius - dials.trayPad),
    );
    const labels: CopyLinkLabels = {
      idle: "Copy",
      copied: "Copied",
      error: "Failed",
      ...labelsProp,
    };
    const prefersReduced = useReducedMotion() ?? false;

    const latest = React.useRef({
      dials,
      labels,
      href,
      display,
      copyValue,
      onCopy,
      onCopyError,
      onReset,
      reduce: prefersReduced,
    });
    latest.current = {
      dials,
      labels,
      href,
      display,
      copyValue,
      onCopy,
      onCopyError,
      onReset,
      reduce: prefersReduced,
    };

    const [status, setStatusState] = React.useState<CopyStatus>("idle");
    const statusRef = React.useRef<CopyStatus>("idle");
    const [slotOpen, setSlotOpenState] = React.useState(true);
    const slotOpenRef = React.useRef(true);
    const [cursorRun, setCursorRun] = React.useState(0);
    const [paused, setPaused] = React.useState(false);
    const [errorPulse, setErrorPulse] = React.useState(0);
    const [announcement, setAnnouncement] = React.useState("");
    const [liquidRun, setLiquidRun] = React.useState(0);

    const morph = useMotionValue(0);
    const iconVis = useMotionValue(1);
    const selRight = useMotionValue(0);
    const selOpacity = useMotionValue(0);
    const liquidLevel = useMotionValue(0);
    const liquidFade = useMotionValue(1);
    const liquidPathD = useMotionValue("");

    const rootRef = React.useRef<HTMLDivElement>(null);
    const anchorRef = React.useRef<HTMLAnchorElement>(null);
    const slotRef = React.useRef<HTMLDivElement>(null);
    const selectionRef = React.useRef<LinkSelectionHandle>(null);

    const runId = React.useRef(0);
    const timersRef = React.useRef<Set<number>>(new Set());
    const controlsRef = React.useRef<AnimationPlaybackControls[]>([]);
    const holdTimerRef = React.useRef<number | null>(null);
    const holdDeadlineRef = React.useRef(0);
    const holdRemainingRef = React.useRef<number | null>(null);
    const pausedRef = React.useRef(false);
    const cursorActiveRef = React.useRef(false);
    const pendingResetRef = React.useRef(false);
    const mountedRef = React.useRef(true);

    const labelStrings = React.useMemo(
      () => Array.from(new Set([labels.idle, labels.copied, labels.error])),
      [labels.idle, labels.copied, labels.error],
    );
    const { widths, ready, hostRef } = useTextWidths(labelStrings, LABEL_FONT);

    const label =
      status === "copied"
        ? labels.copied
        : status === "error"
          ? labels.error
          : labels.idle;
    const srLabel =
      status === "copied"
        ? labels.copied
        : status === "error"
          ? "Copy failed"
          : "Copy link";

    const reserveW = React.useMemo(() => {
      const widest = Math.max(
        widths[labels.idle] ?? 0,
        widths[labels.copied] ?? 0,
        widths[labels.error] ?? 0,
      );
      return (
        2 * dials.pillPadX + dials.iconSize + dials.iconGap + widest
      );
    }, [
      widths,
      labels.idle,
      labels.copied,
      labels.error,
      dials.pillPadX,
      dials.iconSize,
      dials.iconGap,
    ]);

    const labelBoxW = useAnimatedSize(
      widths[label] ?? 0,
      ready,
      prefersReduced,
      dials.widthStiffness,
      dials.widthDamping,
      dials.widthMass,
    );
    const iconSlotW = useAnimatedSize(
      slotOpen ? dials.iconSize + dials.iconGap : 0,
      ready,
      prefersReduced,
      dials.widthStiffness,
      dials.widthDamping,
      dials.widthMass,
    );
    const pillW = useCombinedWidth(iconSlotW, labelBoxW, dials.pillPadX);

    // The link pan takes whatever the tray has left after the pill, so the two
    // pans are always one gap apart instead of one gap plus the pill's reserved
    // label width.
    const linkRef = React.useRef<HTMLDivElement>(null);
    const linkW = useElementWidth(
      linkRef,
      Math.max(0, dials.trayWidth - dials.trayPad * 2 - reserveW - 4),
    );

    const fullDisplay = display ?? href;
    const protocolMatch = /^https?:\/\//i.exec(fullDisplay);
    const protocol = protocolMatch?.[0] ?? "";
    const showProtocol = dials.showProtocol && protocol.length > 0;
    const restText = protocol
      ? fullDisplay.slice(protocol.length)
      : fullDisplay;
    const linkFontClass = dials.linkFont === "mono" ? "font-mono" : "font-sans";
    const remeasureKey = `${linkW.toFixed(2)}|${dials.linkFont}|${dials.linkSize}|${showProtocol}|${fullDisplay}`;

    const rate = Math.max(0.05, dials.speed);
    const holdMs = dials.holdMs / rate;
    const liquidFadeMs = dials.liquidFadeMs / rate;

    function setSlotOpen(open: boolean) {
      slotOpenRef.current = open;
      setSlotOpenState(open);
    }

    function updateStatus(next: CopyStatus) {
      statusRef.current = next;
      setStatusState(next);
    }

    function clearHold() {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      holdRemainingRef.current = null;
    }

    function clearTimers() {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current.clear();
      clearHold();
    }

    function stopControls() {
      controlsRef.current.forEach((control) => control.stop());
      controlsRef.current = [];
    }

    function cancelRun() {
      runId.current += 1;
      clearTimers();
      stopControls();
      cursorActiveRef.current = false;
      pendingResetRef.current = false;
    }

    function schedule(fn: () => void, ms: number) {
      const id = window.setTimeout(() => {
        timersRef.current.delete(id);
        if (!mountedRef.current) return;
        fn();
      }, Math.max(0, ms));
      timersRef.current.add(id);
      return id;
    }

    function track<T extends AnimationPlaybackControls>(control: T): T {
      controlsRef.current.push(control);
      return control;
    }

    function scheduleHold(duration: number) {
      clearHold();
      holdDeadlineRef.current = performance.now() + duration;
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        handleHold();
      }, Math.max(0, duration));
    }

    function handleHold() {
      if (statusRef.current !== "copied") return;
      beginReset();
    }

    function showError(error: unknown) {
      cancelRun();
      selectionRef.current?.clear(0);
      morph.set(0);
      iconVis.set(1);
      setSlotOpen(true);
      setCursorRun(0);
      setPaused(false);
      pausedRef.current = false;
      updateStatus("error");
      cue("error", { emphasis: "subtle" });
      setAnnouncement("Couldn't copy the link");
      setErrorPulse((pulse) => pulse + 1);

      const cfg = latest.current.dials;
      const speed = Math.max(0.05, cfg.speed);
      latest.current.onCopyError?.(error);
      schedule(() => {
        if (statusRef.current !== "error") return;
        updateStatus("idle");
        setAnnouncement("");
      }, cfg.errorHoldMs / speed);
    }

    function startCopy() {
      const cfg = latest.current.dials;
      if (statusRef.current !== "idle" && !cfg.allowRecopy) return;

      cancelRun();
      const run = runId.current;
      const speed = Math.max(0.05, cfg.speed);
      const text = latest.current.copyValue ?? latest.current.href;

      selectionRef.current?.clear(0);
      morph.set(0);
      iconVis.set(1);
      setSlotOpen(true);
      setCursorRun(0);
      setPaused(false);
      pausedRef.current = false;
      setAnnouncement("");

      if (cfg.simulateFailure) {
        showError(new Error("Simulated clipboard failure"));
        return;
      }

      updateStatus("copied");
      cue("success", { emphasis: "subtle" });
      setLiquidRun((n) => n + 1);

      if (latest.current.reduce) {
        selectionRef.current?.selectAll();
      } else {
        const morphSeconds = Math.max(0.05, cfg.morphMs / 1000 / speed);
        const control = track(
          animate(morph, 1, {
            duration: morphSeconds,
            ease: [0.65, 0, 0.35, 1],
          }),
        );
        void control.then(() => {
          if (!mountedRef.current || run !== runId.current) return;
          iconVis.set(0);
          flushSync(() => {
            setCursorRun(run);
          });
          setSlotOpen(false);
          cursorActiveRef.current = true;
        });
      }

      writeToClipboard(text)
        .then(() => {
          if (!mountedRef.current || run !== runId.current) return;
          setAnnouncement("Link copied to clipboard");
          latest.current.onCopy?.(text);
        })
        .catch((error: unknown) => {
          if (!mountedRef.current || run !== runId.current) return;
          showError(error);
        });

      scheduleHold(cfg.holdMs / speed);
    }

    function beginReset() {
      if (statusRef.current !== "copied") return;
      if (cursorActiveRef.current) {
        pendingResetRef.current = true;
        return;
      }

      const cfg = latest.current.dials;
      const speed = Math.max(0.05, cfg.speed);

      clearHold();
      updateStatus("resetting");
      setPaused(false);
      pausedRef.current = false;
      pendingResetRef.current = false;
      morph.set(0);
      selectionRef.current?.deselect({
        durationMs: cfg.deselectMs / speed,
        fade: cfg.deselectFade,
        snap: cfg.snapToChars,
        cursor: cfg.deselectCursor,
      });

      if (!slotOpenRef.current) {
        schedule(() => {
          if (statusRef.current !== "resetting") return;
          setSlotOpen(true);
          iconVis.set(0);
          track(
            animate(iconVis, 1, {
              type: "spring",
              stiffness: cfg.widthStiffness,
              damping: cfg.widthDamping,
              mass: cfg.widthMass,
            }),
          );
        }, cfg.iconReturnDelay / speed);
      }

      schedule(() => {
        if (statusRef.current !== "resetting") return;
        updateStatus("idle");
        setAnnouncement("");
        selectionRef.current?.clear(0);
        latest.current.onReset?.();
      }, cfg.resetMs / speed);
    }

    function handleCursorDone() {
      if (!mountedRef.current) return;
      cursorActiveRef.current = false;
      setCursorRun(0);
      if (pendingResetRef.current && statusRef.current === "copied") {
        pendingResetRef.current = false;
        beginReset();
      }
    }

    function handleHoverChange(hovering: boolean) {
      const cfg = latest.current.dials;
      if (
        !mountedRef.current ||
        !cfg.pauseOnHover ||
        statusRef.current !== "copied"
      ) {
        return;
      }

      if (hovering) {
        if (pausedRef.current || holdTimerRef.current === null) return;
        const remaining = Math.max(
          0,
          holdDeadlineRef.current - performance.now(),
        );
        holdRemainingRef.current = remaining;
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
        pausedRef.current = true;
        setPaused(true);
        return;
      }

      if (!pausedRef.current) return;
      pausedRef.current = false;
      setPaused(false);
      if (statusRef.current === "copied") {
        scheduleHold(holdRemainingRef.current ?? 0);
      }
    }

    function resetNow() {
      cancelRun();
      updateStatus("idle");
      setAnnouncement("");
      setPaused(false);
      pausedRef.current = false;
      setCursorRun(0);
      selectionRef.current?.clear(140);
      morph.set(0);
      setSlotOpen(true);
      if (iconVis.get() < 1) {
        track(
          animate(iconVis, 1, { duration: 0.15, ease: "easeOut" }),
        );
      }
      latest.current.onReset?.();
    }

    React.useImperativeHandle(ref, () => ({
      copy: () => startCopy(),
      reset: resetNow,
    }));

    React.useEffect(() => {
      mountedRef.current = true;
      return () => {
        mountedRef.current = false;
        cancelRun();
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
      <div
        ref={rootRef}
        role="group"
        aria-label="Copy link"
        className={cn(
          "cl-root relative inline-block max-w-full align-middle",
          className,
        )}
        style={{ width: dials.trayWidth }}
      >
        <style>{COPY_LINK_CSS}</style>

        <div
          className="relative flex w-full items-center"
          style={{
            height: dials.trayHeight,
            padding: dials.trayPad,
            borderRadius: dials.trayRadius,
            background: "var(--cl-tray)",
            gap: 4,
          }}
        >
          <div
            ref={linkRef}
            className="relative flex h-full min-w-0 flex-1 items-center"
            style={{
              paddingInline: 12,
              borderRadius: trayInnerRadius,
              background: "var(--cl-link-bg)",
            }}
          >
            <LinkSelection
              ref={selectionRef}
              anchorRef={anchorRef}
              selRight={selRight}
              selOpacity={selOpacity}
              tone={dials.selectionTone}
              radius={dials.selectionRadius}
              padX={dials.selectionPadX}
              padY={dials.selectionPadY}
              snapToChars={dials.snapToChars}
              cursorSize={dials.cursorSize}
              remeasureKey={remeasureKey}
              wave={dials.highlightWave}
            />
            <a
              ref={anchorRef}
              href={href}
              title={fullDisplay}
              onClick={(event) => {
                // The row is a value to copy, not a destination: clicking it
                // must never send the page to the URL.
                event.preventDefault();
              }}
              className={cn(
                "cl-link relative z-10 block w-full truncate",
                linkFontClass,
              )}
              style={{
                fontSize: dials.linkSize,
                lineHeight: 1.6,
                pointerEvents: cursorRun > 0 ? "none" : undefined,
              }}
            >
              {showProtocol ? (
                <span className="text-[var(--cl-muted)]">
                  <LinkChars text={protocol} />
                </span>
              ) : null}
              <span>
                <LinkChars text={restText} />
              </span>
            </a>
          </div>

          <div className="flex h-full flex-none items-center justify-end">
            <CopyPill
              status={status}
              label={label}
              srLabel={srLabel}
              pillW={pillW}
              labelBoxW={labelBoxW}
              iconSlotW={iconSlotW}
              iconVis={iconVis}
              morph={morph}
              liquidLevel={liquidLevel}
              liquidFade={liquidFade}
              liquidPathD={liquidPathD}
              pillHeight={trayInnerHeight}
              radius={trayInnerRadius}
              padX={dials.pillPadX}
              iconSize={dials.iconSize}
              pressStiffness={dials.pressStiffness}
              pressDamping={dials.pressDamping}
              morphRotate={dials.morphRotate}
              morphBlur={dials.morphBlur}
              enterScale={dials.enterScale}
              enterBlur={dials.enterBlur}
              enterY={dials.enterY}
              enterStagger={dials.enterStagger}
              exitMs={dials.exitMs}
              exitScale={dials.exitScale}
              charSpring={{
                stiffness: dials.charStiffness,
                damping: dials.charDamping,
                mass: dials.charMass,
              }}
              speed={dials.speed}
              errorPulse={errorPulse}
              ariaDisabled={status !== "idle" && !dials.allowRecopy}
              onClick={startCopy}
              onHoverChange={handleHoverChange}
              slotRef={slotRef}
              liquid={
                <LiquidLayer
                  status={status}
                  runKey={liquidRun}
                  pillW={pillW}
                  height={trayInnerHeight}
                  enabled={dials.liquid}
                  level={liquidLevel}
                  fade={liquidFade}
                  pathD={liquidPathD}
                  startLevel={dials.startLevel}
                  baseAmp={dials.baseAmp}
                  waveLength={dials.waveLength}
                  flowSpeed={dials.flowSpeed}
                  sloshKick={dials.sloshKick}
                  sloshStiffness={dials.sloshStiffness}
                  sloshDamping={dials.sloshDamping}
                  widthTilt={dials.widthTilt}
                  bubbleCount={dials.bubbleCount}
                  bubbleMinLevel={dials.bubbleMinLevel}
                  gooBlur={dials.gooBlur}
                  gooContrast={dials.gooContrast}
                  fadeMs={liquidFadeMs}
                  intensity={dials.liquidIntensity}
                  holdMs={holdMs}
                  paused={paused}
                  speed={dials.speed}
                />
              }
            />
          </div>
        </div>

        <div className="pointer-events-none absolute inset-0 z-20 overflow-visible">
          {cursorRun > 0 ? (
            <CursorSequence
              key={cursorRun}
              rootRef={rootRef}
              slotRef={slotRef}
              anchorRef={anchorRef}
              selection={selectionRef}
              cursorSize={dials.cursorSize}
              flightType={dials.flightType}
              flightMs={dials.flightMs}
              flightBounce={dials.flightBounce}
              arcStrength={dials.arcStrength}
              arcPeak={dials.arcPeak}
              aimMs={dials.aimMs}
              pressScale={dials.pressScale}
              pressMs={dials.pressMs}
              dragSpeed={dials.dragSpeed}
              dragMin={dials.dragMin}
              dragMax={dials.dragMax}
              dragProfile={dials.dragProfile}
              wobble={dials.wobble}
              holdAfterMs={dials.holdAfterMs}
              cursorFadeMs={dials.cursorFadeMs}
              speed={dials.speed}
              onDone={handleCursorDone}
            />
          ) : null}
        </div>

        <span
          ref={hostRef}
          aria-hidden
          className={cn(
            "pointer-events-none absolute left-0 top-0 select-none whitespace-pre opacity-0",
            LABEL_FONT,
          )}
          style={{ visibility: "hidden" }}
        >
          {labelStrings.map((text) => (
            <span key={text} data-width-key={text}>
              {text}
            </span>
          ))}
        </span>

        <span
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {announcement}
        </span>
      </div>
    );
  },
);
