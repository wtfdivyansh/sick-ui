"use client";

import { play as cue } from "cuelume";
import * as React from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { cn } from "../../../lib/utils";
import {
  cellRadii,
  layoutCells,
  pointerToCellIndex,
  reservedWidth,
  sanitizeCode,
  totalFromGroups,
  type OtpCharType,
} from "./otpLayout";
import { Input } from "@ui-sdk/react/input";

export type OtpSeparator = "dash" | "dot" | "none";
export type OtpSpreadOn = "focus" | "always";
export type OtpErrorStyle = "strike" | "flash";
export type OtpStatus = "idle" | "verifying" | "success" | "error";
type InternalStatus = OtpStatus | "complete";

export interface OtpSpring {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface OtpDigitSpring {
  stiffness: number;
  damping: number;
}

export interface OtpLabels {
  idle?: string;
  verifying?: string;
  success?: string;
  error?: string;
}

export interface OtpInputProps {
  groups?: number[];
  type?: OtpCharType;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  onComplete?: (value: string) => void;
  verify?: (code: string) => Promise<boolean>;
  status?: OtpStatus;
  onSuccess?: (code: string) => void;
  onError?: (code: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
  mask?: boolean;
  resetOnError?: boolean;
  resetOnSuccess?: boolean;
  labels?: OtpLabels;
  className?: string;

  cellWidth?: number;
  cellHeight?: number;
  gapOpen?: number;
  groupGap?: number;
  separator?: OtpSeparator;
  dashWidth?: number;
  dashThickness?: number;
  fontSize?: number;
  dotSize?: number;
  spreadOn?: OtpSpreadOn;
  spreadSpring?: OtpSpring;
  mergeSpring?: OtpSpring;
  digitSpring?: OtpDigitSpring;
  waveSpeed?: number;
  waveDepth?: number;
  successPop?: number;
  checkDuration?: number;
  invertDuration?: number;
  errorStyle?: OtpErrorStyle;
  shakeAmount?: number;
  shakeDuration?: number;
  errorHold?: number;
  successHold?: number;
  blurOnComplete?: boolean;
}

export interface OtpInputHandle {
  focus: () => void;
  reset: () => void;
  fill: (code: string) => void;
  triggerSuccess: () => void;
  triggerError: () => void;
}

export const OTP_DEFAULTS = {
  groups: [3, 3] as number[],
  cellWidth: 48,
  cellHeight: 60,
  gapOpen: 10,
  groupGap: 40,
  separator: "dash" as OtpSeparator,
  dashWidth: 30,
  dashThickness: 8,
  fontSize: 24,
  dotSize: 6,
  spreadOn: "focus" as OtpSpreadOn,
  spreadSpring: { stiffness: 280, damping: 28, mass: 1.2 } satisfies OtpSpring,
  mergeSpring: { stiffness: 220, damping: 26, mass: 1.3 } satisfies OtpSpring,
  digitSpring: { stiffness: 400, damping: 16 } satisfies OtpDigitSpring,
  waveSpeed: 1.2,
  waveDepth: 0.65,
  successPop: 1.03,
  checkDuration: 0.26,
  invertDuration: 0.18,
  errorStyle: "strike" as OtpErrorStyle,
  shakeAmount: 9,
  shakeDuration: 0.5,
  errorHold: 1.5,
  successHold: 3,
  resetOnError: true,
  resetOnSuccess: true,
  blurOnComplete: true,
} as const;

const CELL_RADIUS_FACTOR = 0.5;

function prefersCoarsePointer(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: coarse)").matches;
}

interface OtpCellProps {
  index: number;
  char: string | undefined;
  total: number;
  width: number;
  height: number;
  radius: number;
  fontSize: number;
  dotSize: number;
  mask: boolean;
  reduce: boolean;
  isActive: boolean;
  isFocusCell: boolean;
  showCaret: boolean;
  /** 0 while the cells merge into one pan, 1 once they stand apart as their own pans. */
  pan: MotionValue<number>;
  successHidden: boolean;
  errorTint: boolean;
  clearing: boolean;
  enterDelay: number;
  digitSpring: OtpDigitSpring;
  wave: MotionValue<number>;
  waveDepth: number;
  verifying: boolean;
  invert: MotionValue<number>;
  flashDigits: boolean;
  registerRef: (index: number, node: HTMLDivElement | null) => void;
}

function OtpCell({
  index,
  char,
  total,
  width,
  height,
  radius,
  fontSize,
  dotSize,
  mask,
  reduce,
  isActive,
  isFocusCell,
  showCaret,
  pan,
  successHidden,
  errorTint,
  clearing,
  enterDelay,
  digitSpring,
  wave,
  waveDepth,
  verifying,
  invert,
  flashDigits,
  registerRef,
}: OtpCellProps) {
  const hasChar = Boolean(char);
  const [maskedChar, setMaskedChar] = React.useState<string | null>(() =>
    mask && char ? char : null,
  );
  const lastCharRef = React.useRef<string | undefined>(char);

  React.useEffect(() => {
    const isNewChar = lastCharRef.current !== char;
    lastCharRef.current = char;

    if (!mask || !char) {
      setMaskedChar(null);
      return;
    }
    if (!isNewChar) {
      setMaskedChar(char);
      return;
    }

    setMaskedChar(null);
    const timer = window.setTimeout(() => setMaskedChar(char), 400);
    return () => window.clearTimeout(timer);
  }, [char, mask]);

  const waveOpacity = useTransform(wave, (value) => {
    const phase = value - index / Math.max(1, total);
    return 1 - waveDepth * (0.5 - 0.5 * Math.cos(2 * Math.PI * phase));
  });

  // A wrong code turns the digits red in both error styles: the strike crosses them out,
  // the flash fills over them, and the colour is the same warning either way.
  const digitColor = useTransform(invert, (value) =>
    errorTint || (flashDigits && value > 0.35)
      ? "var(--otp-flash-ink)"
      : "var(--otp-ink)",
  );

  const displayChar = char && mask && maskedChar === char ? "•" : char;
  const exitDelay = reduce ? 0 : clearing ? (total - 1 - index) * 0.03 : 0;
  const digitTransition = successHidden
    ? reduce
      ? { duration: 0 }
      : { duration: 0.2, delay: index * 0.02, ease: "easeOut" as const }
    : reduce
      ? { duration: 0 }
      : {
          type: "spring" as const,
          stiffness: digitSpring.stiffness,
          damping: digitSpring.damping,
          delay: enterDelay,
        };

  return (
    <div
      ref={(node) => {
        registerRef(index, node);
      }}
      aria-hidden="true"
      data-otp-cell="true"
      data-active={isActive ? "true" : "false"}
      data-focus-cell={isFocusCell ? "true" : "false"}
      className={cn(
        "relative flex shrink-0 items-center justify-center transition-[background-color] duration-150",
        isActive && "otp-cell-active",
      )}
      style={{
        width,
        height,
        ...cellRadii(index, total, radius),
      }}
    >
      {/* The cell's own pan. It fades out as the cells merge, so the cluster can draw
          one continuous pan behind them: side-by-side translucent pans that touch at a
          fractional x show a seam of double ink (and of none) along every boundary. */}
      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundColor: isActive
            ? "var(--otp-cell-active)"
            : "var(--otp-cell)",
          borderRadius: "inherit",
          opacity: pan,
        }}
      />

      <motion.span
        aria-hidden="true"
        className="pointer-events-none absolute rounded-full"
        initial={false}
        animate={{
          scale: hasChar || showCaret ? 0 : 1,
          opacity: hasChar || showCaret ? 0 : 1,
        }}
        transition={
          reduce
            ? { duration: 0 }
            : { type: "spring", stiffness: 420, damping: 28 }
        }
        style={{
          width: dotSize,
          height: dotSize,
          // Empty cells read as the separator's ink, not as entered digits.
          backgroundColor: "var(--otp-dash)",
        }}
      />

      <AnimatePresence initial={false}>
        {char ? (
          <motion.span
            key={char}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center font-medium transition-colors duration-200"
            initial={
              reduce
                ? { opacity: 0 }
                : { scale: 0.6, opacity: 0, filter: "blur(4px)" }
            }
            animate={{
              scale: successHidden ? 0.8 : 1,
              opacity: successHidden ? 0 : 1,
              filter: "blur(0px)",
            }}
            exit={{
              scale: 0.6,
              opacity: 0,
              filter: "blur(4px)",
              transition: {
                duration: reduce ? 0 : 0.16,
                delay: exitDelay,
                ease: "easeOut",
              },
            }}
            transition={digitTransition}
            style={{
              fontSize,
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1,
            }}
          >
            <motion.span
              style={{
                // The flash paints over the digits, so they step out of the way rather
                // than showing through its translucent fill as solid shapes.
                opacity: flashDigits ? 0 : verifying ? waveOpacity : 1,
                color: digitColor,
              }}
            >
              {displayChar}
            </motion.span>
          </motion.span>
        ) : null}
      </AnimatePresence>

      {showCaret ? (
        <span
          aria-hidden="true"
          className="otp-caret pointer-events-none absolute"
          style={{
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            width: 2,
            height: Math.round(height * 0.42),
            borderRadius: 1,
            backgroundColor: "var(--otp-ink)",
          }}
        />
      ) : null}
    </div>
  );
}

interface OtpSeparatorProps {
  separator: OtpSeparator;
  gapWidth: MotionValue<string>;
  height: number;
  dashWidth: number;
  dashThickness: number;
  dotSize: number;
  merge: MotionValue<number>;
}

function OtpSeparator({
  separator,
  gapWidth,
  height,
  dashWidth,
  dashThickness,
  dotSize,
  merge,
}: OtpSeparatorProps) {
  const presence = useTransform(merge, (value) => 1 - value);

  return (
    <motion.div
      aria-hidden="true"
      className="relative flex shrink-0 items-center justify-center"
      style={{ width: gapWidth, height }}
    >
      {separator === "dash" ? (
        <motion.div
          style={{
            width: dashWidth,
            height: dashThickness,
            backgroundColor: "var(--otp-dash)",
            opacity: presence,
            scaleX: presence,
          }}
        />
      ) : null}
      {separator === "dot" ? (
        <motion.div
          style={{
            width: dotSize,
            height: dotSize,
            borderRadius: 999,
            backgroundColor: "var(--otp-dash)",
            opacity: presence,
            scale: presence,
          }}
        />
      ) : null}
    </motion.div>
  );
}

interface OtpCaptionProps {
  text: string;
  reduce: boolean;
}

// Purely visual: the crossfade keeps the outgoing and incoming text mounted
// together, so a live region here would announce both. Status is announced
// once from the single sr-only region below the input.
function OtpCaption({ text, reduce }: OtpCaptionProps) {
  return (
    <div
      aria-hidden="true"
      className="flex h-5 items-center justify-center overflow-hidden"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={text}
          initial={
            reduce
              ? { opacity: 0 }
              : { opacity: 0, y: 4, filter: "blur(2px)" }
          }
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={
            reduce
              ? { opacity: 0 }
              : { opacity: 0, y: -4, filter: "blur(2px)" }
          }
          transition={{ duration: reduce ? 0 : 0.18, ease: "easeOut" }}
          className="text-[12px] leading-5"
          style={{ color: "var(--otp-caption)" }}
        >
          {text}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

export const OtpInput = React.forwardRef<OtpInputHandle, OtpInputProps>(
  function OtpInput(props, ref) {
    const {
      groups = OTP_DEFAULTS.groups,
      type = "numeric",
      value,
      defaultValue = "",
      onChange,
      onComplete,
      verify,
      status: controlledStatus,
      onSuccess,
      onError,
      autoFocus = false,
      disabled = false,
      mask = false,
      resetOnError = OTP_DEFAULTS.resetOnError,
      resetOnSuccess = OTP_DEFAULTS.resetOnSuccess,
      labels,
      className,
      cellWidth = OTP_DEFAULTS.cellWidth,
      cellHeight = OTP_DEFAULTS.cellHeight,
      gapOpen = OTP_DEFAULTS.gapOpen,
      groupGap = OTP_DEFAULTS.groupGap,
      separator = OTP_DEFAULTS.separator,
      dashWidth = OTP_DEFAULTS.dashWidth,
      dashThickness = OTP_DEFAULTS.dashThickness,
      fontSize = OTP_DEFAULTS.fontSize,
      dotSize = OTP_DEFAULTS.dotSize,
      spreadOn = OTP_DEFAULTS.spreadOn,
      spreadSpring = OTP_DEFAULTS.spreadSpring,
      mergeSpring = OTP_DEFAULTS.mergeSpring,
      digitSpring = OTP_DEFAULTS.digitSpring,
      waveSpeed = OTP_DEFAULTS.waveSpeed,
      waveDepth = OTP_DEFAULTS.waveDepth,
      successPop = OTP_DEFAULTS.successPop,
      checkDuration = OTP_DEFAULTS.checkDuration,
      invertDuration = OTP_DEFAULTS.invertDuration,
      errorStyle = OTP_DEFAULTS.errorStyle,
      shakeAmount = OTP_DEFAULTS.shakeAmount,
      shakeDuration = OTP_DEFAULTS.shakeDuration,
      errorHold = OTP_DEFAULTS.errorHold,
      successHold = OTP_DEFAULTS.successHold,
      blurOnComplete = OTP_DEFAULTS.blurOnComplete,
    } = props;

    const reduce = Boolean(useReducedMotion());
    const isStatusControlled = controlledStatus !== undefined;
    const safeGroups = React.useMemo(
      () => (groups.length > 0 ? groups : [0]),
      [groups],
    );
    const total = React.useMemo(() => totalFromGroups(safeGroups), [safeGroups]);
    const cells = React.useMemo(() => layoutCells(safeGroups), [safeGroups]);
    const reserved = React.useMemo(
      () => reservedWidth(safeGroups, cellWidth, gapOpen, groupGap),
      [safeGroups, cellWidth, gapOpen, groupGap],
    );

    const [internalValue, setInternalValue] = React.useState(() =>
      sanitizeCode(defaultValue, type).slice(0, total),
    );
    const [internalStatus, setInternalStatus] =
      React.useState<InternalStatus>("idle");
    const [focused, setFocused] = React.useState(false);
    const [keyboardFocus, setKeyboardFocus] = React.useState(false);
    const keyboardIntentRef = React.useRef(false);
    const [selection, setSelection] = React.useState({ start: 0, end: 0 });
    const [staggerBatch, setStaggerBatch] = React.useState(false);
    const [clearing, setClearing] = React.useState(false);
    const announcementFor = React.useCallback(
      (next: InternalStatus) =>
        next === "success"
          ? labels?.success ?? "Code verified"
          : next === "error"
            ? labels?.error ?? "Incorrect code"
            : next === "verifying"
              ? labels?.verifying ?? "Checking code"
              : "",
      [labels?.success, labels?.error, labels?.verifying],
    );
    const [announcement, setAnnouncement] = React.useState(() =>
      controlledStatus === "success" ||
      controlledStatus === "error" ||
      controlledStatus === "verifying"
        ? announcementFor(controlledStatus)
        : "",
    );

    const status: InternalStatus = isStatusControlled
      ? controlledStatus
      : internalStatus;

    // Hold the last result tone while the overlay fades out after status moves on.
    const flashToneRef = React.useRef<"success" | "error">(
      status === "error" ? "error" : "success",
    );
    if (status === "success" || status === "error") {
      flashToneRef.current = status;
    }
    // The answer, once: right or wrong.
    const heardRef = React.useRef(status);
    React.useEffect(() => {
      if (heardRef.current === status) return;
      heardRef.current = status;
      if (status === "success") cue("success");
      else if (status === "error") cue("error");
    }, [status]);

    const code = React.useMemo(
      () =>
        sanitizeCode(
          value !== undefined ? value : internalValue,
          type,
        ).slice(0, total),
      [value, internalValue, type, total],
    );

    const isLocked =
      status === "verifying" || status === "success" || status === "error";
    const isMerged =
      (total > 0 && code.length === total) ||
      status === "verifying" ||
      status === "success" ||
      status === "error";

    const inputRef = React.useRef<HTMLInputElement>(null);
    const cellRefs = React.useRef<Array<HTMLDivElement | null>>([]);
    const helpId = React.useId();

    const codeRef = React.useRef(code);
    codeRef.current = code;
    const statusRef = React.useRef(status);
    statusRef.current = status;
    const wasFocusedRef = React.useRef(false);
    const verifyTokenRef = React.useRef(0);
    const selectionRef = React.useRef(selection);
    selectionRef.current = selection;

    const activeIndex = Math.min(
      selection.start,
      Math.max(0, total - 1),
    );

    const spread = useMotionValue(0);
    const merge = useMotionValue(isMerged ? 1 : 0);
    const wave = useMotionValue(0);
    const invert = useMotionValue(status === "success" ? 1 : 0);
    const shakeX = useMotionValue(0);
    const popScale = useMotionValue(1);
    const initialStrike = status === "error" && errorStyle === "strike" ? 1 : 0;
    const strikeScale = useMotionValue(initialStrike);
    const strikeAlpha = useMotionValue(initialStrike);
    const flashScaleX = useMotionValue(1);
    const flashScaleY = useMotionValue(1);
    const sheenProgress = useMotionValue(0);
    const sheenX = useTransform(sheenProgress, [0, 1], ["-140%", "420%"]);
    const sheenOpacity = useMotionValue(0);

    const gapOpenMV = useMotionValue(gapOpen);
    const groupGapMV = useMotionValue(groupGap);

    React.useEffect(() => {
      gapOpenMV.set(gapOpen);
    }, [gapOpen, gapOpenMV]);
    React.useEffect(() => {
      groupGapMV.set(groupGap);
    }, [groupGap, groupGapMV]);

    const cellGap = useTransform<number, string>(
      [spread, merge, gapOpenMV],
      ([currentSpread, currentMerge, currentGap]) =>
        `${currentSpread * (1 - currentMerge) * currentGap}px`,
    );
    const groupGapValue = useTransform<number, string>(
      [merge, groupGapMV],
      ([currentMerge, currentGap]) =>
        `${(1 - currentMerge) * currentGap}px`,
    );
    // While the cells touch, each group draws one pan and the cells' own pans fade out;
    // once they spread, each cell carries its own. Two translucent pans butted together
    // never tile cleanly at a fractional x, which showed as a seam per cell in dark mode.
    // The pan stops at the group gap, so the separator inside it has no background.
    const groupPan = useTransform(spread, [0, 0.12], [1, 0]);
    const cellPan = useTransform(spread, [0, 0.12], [0, 1]);

    const batchTimer = React.useRef<number | null>(null);
    const autoClearTimer = React.useRef<number | null>(null);
    const finishClearTimer = React.useRef<number | null>(null);
    const flashTimer = React.useRef<number | null>(null);
    const popTimer = React.useRef<number | null>(null);

    const clearTransitionTimers = React.useCallback(() => {
      if (autoClearTimer.current !== null) {
        window.clearTimeout(autoClearTimer.current);
        autoClearTimer.current = null;
      }
      if (flashTimer.current !== null) {
        window.clearTimeout(flashTimer.current);
        flashTimer.current = null;
      }
      if (popTimer.current !== null) {
        window.clearTimeout(popTimer.current);
        popTimer.current = null;
      }
      if (finishClearTimer.current !== null) {
        window.clearTimeout(finishClearTimer.current);
        finishClearTimer.current = null;
      }
    }, []);

    React.useEffect(() => {
      return () => {
        clearTransitionTimers();
        if (batchTimer.current !== null) {
          window.clearTimeout(batchTimer.current);
        }
      };
    }, [clearTransitionTimers]);

    const onChangeRef = React.useRef(onChange);
    onChangeRef.current = onChange;
    const onCompleteRef = React.useRef(onComplete);
    onCompleteRef.current = onComplete;
    const verifyRef = React.useRef(verify);
    verifyRef.current = verify;
    const onSuccessRef = React.useRef(onSuccess);
    onSuccessRef.current = onSuccess;
    const onErrorRef = React.useRef(onError);
    onErrorRef.current = onError;

    const commit = (rawValue: string) => {
      const next = sanitizeCode(rawValue, type).slice(0, total);
      codeRef.current = next;
      if (value === undefined) setInternalValue(next);
      onChangeRef.current?.(next);
      return next;
    };
    const commitRef = React.useRef(commit);
    commitRef.current = commit;

    const placeCaret = (index: number) => {
      const input = inputRef.current;
      if (!input) return;
      const filled = index >= 0 && index < codeRef.current.length;
      const start = filled
        ? Math.min(index, Math.max(0, total - 1))
        : codeRef.current.length;
      const end = filled ? Math.min(start + 1, codeRef.current.length) : start;
      try {
        input.setSelectionRange(start, end);
      } catch {
        /* the selection API can throw on hidden inputs in older browsers */
      }
      setSelection({ start, end });
    };
    const placeCaretRef = React.useRef(placeCaret);
    placeCaretRef.current = placeCaret;

    const normalizeSelection = () => {
      const input = inputRef.current;
      if (!input) return;
      const length = codeRef.current.length;
      const rawStart = input.selectionStart ?? length;
      const rawEnd = input.selectionEnd ?? rawStart;

      if (rawStart === rawEnd && rawStart < length) {
        const index = Math.min(rawStart, Math.max(0, total - 1));
        if (index < length) {
          input.setSelectionRange(index, index + 1);
          setSelection({ start: index, end: index + 1 });
          return;
        }
      }

      if (
        rawStart === rawEnd &&
        rawStart === length &&
        length === total &&
        total > 0
      ) {
        input.setSelectionRange(total - 1, total);
        setSelection({ start: total - 1, end: total });
        return;
      }

      setSelection({ start: rawStart, end: rawEnd });
    };
    const normalizeSelectionRef = React.useRef(normalizeSelection);
    normalizeSelectionRef.current = normalizeSelection;

    const markBatch = () => {
      setStaggerBatch(true);
      if (batchTimer.current !== null) {
        window.clearTimeout(batchTimer.current);
      }
      batchTimer.current = window.setTimeout(() => {
        setStaggerBatch(false);
        batchTimer.current = null;
      }, 700);
    };
    const markBatchRef = React.useRef(markBatch);
    markBatchRef.current = markBatch;

    // Geometry: spread and merge own their springs, and retargeting mid-flight
    // simply takes over the motion value so velocity carries through.
    const spreadControls = React.useRef<{ stop: () => void } | null>(null);
    const mergeControls = React.useRef<{ stop: () => void } | null>(null);

    React.useEffect(() => {
      const target = isMerged ? 0 : focused || spreadOn === "always" ? 1 : 0;
      spreadControls.current = animate(
        spread,
        target,
        reduce
          ? { duration: 0.12, ease: "easeOut" }
          : {
              type: "spring",
              stiffness: spreadSpring.stiffness,
              damping: spreadSpring.damping,
              mass: spreadSpring.mass,
            },
      );
    }, [
      isMerged,
      focused,
      spreadOn,
      reduce,
      spreadSpring.stiffness,
      spreadSpring.damping,
      spreadSpring.mass,
      spread,
    ]);

    React.useEffect(() => {
      mergeControls.current = animate(
        merge,
        isMerged ? 1 : 0,
        reduce
          ? { duration: 0.12, ease: "easeOut" }
          : {
              type: "spring",
              stiffness: mergeSpring.stiffness,
              damping: mergeSpring.damping,
              mass: mergeSpring.mass,
            },
      );
    }, [
      isMerged,
      reduce,
      mergeSpring.stiffness,
      mergeSpring.damping,
      mergeSpring.mass,
      merge,
    ]);

    React.useEffect(() => {
      return () => {
        spreadControls.current?.stop();
        mergeControls.current?.stop();
      };
    }, []);

    React.useEffect(() => {
      if (status !== "verifying" || reduce) {
        wave.set(0);
        return;
      }
      wave.set(0);
      const controls = animate(wave, 1, {
        duration: waveSpeed,
        repeat: Infinity,
        ease: "linear",
      });
      return () => controls.stop();
    }, [status, waveSpeed, reduce, wave]);

    const handleCompleteRef = React.useRef<(fullCode: string) => void>(
      () => {},
    );
    handleCompleteRef.current = (fullCode: string) => {
      onCompleteRef.current?.(fullCode);

      if (blurOnComplete && prefersCoarsePointer()) {
        inputRef.current?.blur();
      }

      if (isStatusControlled) return;

      const verifier = verifyRef.current;
      if (verifier) {
        const token = verifyTokenRef.current + 1;
        verifyTokenRef.current = token;
        setInternalStatus("verifying");
        verifier(fullCode).then(
          (ok) => {
            if (verifyTokenRef.current !== token) return;
            setInternalStatus(ok ? "success" : "error");
          },
          () => {
            if (verifyTokenRef.current !== token) return;
            setInternalStatus("error");
          },
        );
      } else {
        setInternalStatus("complete");
      }
    };

    // Completion is detected on the length transition only, never at mount.
    const previousLengthRef = React.useRef(code.length);
    React.useEffect(() => {
      const previousLength = previousLengthRef.current;
      previousLengthRef.current = code.length;

      if (previousLength < total && code.length === total && !isLocked) {
        handleCompleteRef.current(code);
        return;
      }

      if (
        code.length < total &&
        !isLocked &&
        status === "complete" &&
        !isStatusControlled
      ) {
        setInternalStatus("idle");
      }
    }, [code, code.length, total, isLocked, status, isStatusControlled]);

    const beginClearRef = React.useRef<() => void>(() => {});
    beginClearRef.current = () => {
      const from = statusRef.current;
      if (from !== "error" && from !== "success") return;
      if (finishClearTimer.current !== null) {
        window.clearTimeout(finishClearTimer.current);
      }

      setClearing(true);

      // A success fill has to fade out as well, or the pill would stay green
      // behind the digits that are being cleared.
      if (from === "success") {
        animate(invert, 0, { duration: reduce ? 0.12 : 0.18, ease: "easeOut" });
      }

      if (reduce) {
        animate(strikeAlpha, 0, { duration: 0.12, ease: "easeOut" });
      } else {
        animate(strikeScale, 0, { duration: 0.18, ease: "easeOut" });
        animate(strikeAlpha, 0, { duration: 0.12, delay: 0.08 });
      }
      // The error fill leaves with the digits it covers, in either motion mode.
      if (errorStyle === "flash") {
        animate(invert, 0, {
          duration: reduce ? 0.12 : 0.18,
          ease: "easeOut",
        });
      }

      // Clearing immediately lets each cell's exit delay remove digits from
      // the right, smallest stagger that still reads as a sweep.
      commitRef.current("");

      const settleDelay = reduce ? 0 : total * 30 + 190;
      finishClearTimer.current = window.setTimeout(() => {
        finishClearTimer.current = null;
        setClearing(false);
        setInternalStatus("idle");
        setSelection({ start: 0, end: 0 });
        if (autoFocus || wasFocusedRef.current) {
          inputRef.current?.focus();
          placeCaretRef.current(0);
        }
      }, settleDelay);
    };

    const statusTransitionRef = React.useRef<InternalStatus>(status);

    React.useEffect(() => {
      const previous = statusTransitionRef.current;
      if (previous === status) return;
      statusTransitionRef.current = status;

      clearTransitionTimers();

      if (status === "success") {
        onSuccessRef.current?.(codeRef.current);
        setAnnouncement(announcementFor("success"));
        shakeX.jump(0);
        popScale.jump(1);
        strikeScale.jump(0);
        strikeAlpha.jump(0);

        if (reduce) {
          flashScaleX.jump(1);
          flashScaleY.jump(1);
          sheenProgress.jump(0);
          sheenOpacity.jump(0);
          animate(invert, 1, { duration: 0.12, ease: "easeOut" });
        } else {
          flashScaleX.jump(0.9);
          flashScaleY.jump(0.8);
          animate(flashScaleX, 1, {
            type: "spring",
            stiffness: 480,
            damping: 17,
            mass: 0.9,
          });
          animate(flashScaleY, 1, {
            type: "spring",
            stiffness: 620,
            damping: 14,
            mass: 0.9,
          });
          sheenProgress.jump(0);
          sheenOpacity.jump(0);
          animate(sheenProgress, 1, {
            duration: 0.72,
            delay: 0.08,
            ease: [0.33, 1, 0.68, 1],
          });
          animate(sheenOpacity, [0, 1, 0], {
            duration: 0.72,
            delay: 0.08,
            times: [0, 0.35, 1],
            ease: "easeInOut",
          });
          animate(invert, 1, {
            duration: invertDuration,
            ease: "easeOut",
          });
          popTimer.current = window.setTimeout(() => {
            const up = animate(popScale, successPop, {
              type: "spring",
              stiffness: 360,
              damping: 18,
              mass: 0.7,
            });
            up.then(() => {
              if (statusRef.current !== "success") return;
              animate(popScale, 1, {
                type: "spring",
                stiffness: 300,
                damping: 24,
                mass: 0.9,
              });
            });
          }, 240);
        }

        if (!isStatusControlled && resetOnSuccess) {
          autoClearTimer.current = window.setTimeout(() => {
            beginClearRef.current();
          }, successHold * 1000);
        }
        return;
      }

      if (status === "error") {
        onErrorRef.current?.(codeRef.current);
        setAnnouncement(announcementFor("error"));
        popScale.jump(1);
        shakeX.jump(0);

        if (!reduce && shakeAmount > 0) {
          const amount = shakeAmount;
          animate(
            shakeX,
            [
              0,
              -amount,
              amount,
              -amount * (2 / 3),
              amount * (2 / 3),
              -amount / 3,
              amount / 3,
              0,
            ],
            { duration: shakeDuration, ease: "easeOut" },
          );
        }

        sheenOpacity.jump(0);

        if (errorStyle === "strike") {
          flashScaleX.jump(1);
          flashScaleY.jump(1);
          // A forced error after success still has the ink fill on screen.
          animate(invert, 0, {
            duration: reduce ? 0.12 : 0.16,
            ease: "easeOut",
          });
          if (reduce) {
            strikeScale.jump(1);
            strikeAlpha.jump(0);
            animate(strikeAlpha, 1, { duration: 0.12, ease: "easeOut" });
          } else {
            strikeAlpha.jump(1);
            strikeScale.jump(0);
            animate(strikeScale, 1, { duration: 0.22, ease: "easeOut" });
          }
        } else {
          strikeAlpha.jump(0);
          strikeScale.jump(0);
          if (reduce) {
            flashScaleX.jump(1);
            flashScaleY.jump(1);
            sheenProgress.jump(0);
          } else {
            flashScaleX.jump(0.86);
            flashScaleY.jump(0.7);
            animate(flashScaleX, 1, {
              type: "spring",
              stiffness: 560,
              damping: 15,
              mass: 0.85,
            });
            animate(flashScaleY, 1, {
              type: "spring",
              stiffness: 700,
              damping: 12,
              mass: 0.85,
            });
            sheenProgress.jump(0);
            animate(sheenProgress, 1, {
              duration: 0.36,
              delay: 0.04,
              ease: "easeOut",
            });
            animate(sheenOpacity, [0, 1, 0], {
              duration: 0.36,
              delay: 0.04,
              times: [0, 0.3, 1],
              ease: "easeInOut",
            });
          }
          animate(invert, 1, { duration: 0.14, ease: "easeOut" });
          // The fill is the failure state, not just the shake's flash: it holds for
          // the whole error hold and leaves when the code is cleared. Only a fan
          // that keeps the code (no reset) needs its own exit.
          if (!resetOnError) {
            flashTimer.current = window.setTimeout(() => {
              if (statusRef.current !== "error") return;
              animate(invert, 0, { duration: 0.26, ease: "easeInOut" });
            }, errorHold * 1000);
          }
        }

        if (!isStatusControlled && resetOnError) {
          autoClearTimer.current = window.setTimeout(() => {
            beginClearRef.current();
          }, errorHold * 1000);
        }
        return;
      }

      if (status === "idle") {
        setAnnouncement("");
        setClearing(false);
        shakeX.jump(0);
        popScale.jump(1);
        sheenOpacity.jump(0);
        animate(invert, 0, {
          duration: reduce ? 0.12 : 0.18,
          ease: "easeOut",
        });
        if (reduce) {
          animate(strikeAlpha, 0, { duration: 0.12, ease: "easeOut" });
        } else {
          animate(strikeScale, 0, { duration: 0.18, ease: "easeOut" });
          animate(strikeAlpha, 0, { duration: 0.12, delay: 0.08 });
        }
        return;
      }

      // complete / verifying: clear any result layer.
      setAnnouncement(
        status === "verifying" ? announcementFor("verifying") : "",
      );
      strikeAlpha.jump(0);
      strikeScale.jump(0);
      shakeX.jump(0);
      popScale.jump(1);
      sheenOpacity.jump(0);
      animate(invert, 0, { duration: reduce ? 0.12 : 0.15, ease: "easeOut" });
    }, [
      status,
      reduce,
      invertDuration,
      successPop,
      shakeAmount,
      shakeDuration,
      errorStyle,
      errorHold,
      resetOnError,
      resetOnSuccess,
      successHold,
      isStatusControlled,
      announcementFor,
      clearTransitionTimers,
      invert,
      shakeX,
      popScale,
      strikeScale,
      strikeAlpha,
      flashScaleX,
      flashScaleY,
      sheenProgress,
      sheenOpacity,
    ]);

    React.useEffect(() => {
      if (!autoFocus || disabled) return;
      inputRef.current?.focus();
    }, [autoFocus, disabled]);

    const handleInput = (event: React.ChangeEvent<HTMLInputElement>) => {
      if (disabled || isLocked) return;
      const previous = codeRef.current;
      const next = sanitizeCode(event.target.value, type).slice(0, total);
      if (next === previous) {
        window.requestAnimationFrame(() =>
          normalizeSelectionRef.current(),
        );
        return;
      }
      if (next.length - previous.length > 1) {
        markBatchRef.current();
      }
      commit(next);
      const replacedFullCode =
        previous.length === total && next.length === total && next !== previous;
      if (replacedFullCode) {
        handleCompleteRef.current(next);
      } else if (next.length < total && statusRef.current === "complete") {
        setInternalStatus("idle");
      }
      window.requestAnimationFrame(() => normalizeSelectionRef.current());
    };

    const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
      event.preventDefault();
      if (disabled || isLocked) return;

      const pasted = sanitizeCode(
        event.clipboardData.getData("text"),
        type,
      ).slice(0, total);
      if (!pasted) return;

      const input = inputRef.current;
      const previous = codeRef.current;
      const start = input?.selectionStart ?? previous.length;
      const end = input?.selectionEnd ?? start;
      const next =
        pasted.length >= total
          ? pasted.slice(0, total)
          : (previous.slice(0, start) + pasted + previous.slice(end)).slice(
              0,
              total,
            );

      if (next.length - previous.length > 1) {
        markBatchRef.current();
      }
      commit(next);
      const replacedFullCode =
        previous.length === total && next.length === total && next !== previous;
      if (replacedFullCode) {
        handleCompleteRef.current(next);
      } else if (next.length < total && statusRef.current === "complete") {
        setInternalStatus("idle");
      }
      window.requestAnimationFrame(() => {
        const length = codeRef.current.length;
        placeCaretRef.current(length >= total ? Math.max(0, total - 1) : length);
      });
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (disabled) return;
      // Browser and screen-reader shortcuts own these combos; only bare keys
      // move the visual caret.
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (isLocked) {
        if (
          event.key.length === 1 ||
          event.key === "Backspace" ||
          event.key === "Delete"
        ) {
          event.preventDefault();
        }
        return;
      }

      const current = Math.min(
        selectionRef.current.start,
        Math.max(0, total - 1),
      );

      switch (event.key) {
        case "ArrowLeft":
          event.preventDefault();
          placeCaretRef.current(Math.max(0, current - 1));
          break;
        case "ArrowRight":
          event.preventDefault();
          placeCaretRef.current(Math.min(Math.max(0, total - 1), current + 1));
          break;
        case "Home":
          event.preventDefault();
          placeCaretRef.current(0);
          break;
        case "End":
          event.preventDefault();
          placeCaretRef.current(
            codeRef.current.length >= total
              ? Math.max(0, total - 1)
              : codeRef.current.length,
          );
          break;
        default:
          break;
      }
    };

    const handlePointerDown = (event: React.PointerEvent<HTMLInputElement>) => {
      if (disabled) return;
      if (isLocked) return;
      event.preventDefault();
      inputRef.current?.focus();
      const rects = cells
        .map((cell) => cellRefs.current[cell.index]?.getBoundingClientRect())
        .filter((rect): rect is DOMRect => Boolean(rect));
      const index = pointerToCellIndex(event.clientX, rects);
      placeCaretRef.current(index);
    };

    const handleFocus = () => {
      setFocused(true);
      setKeyboardFocus(keyboardIntentRef.current);
      keyboardIntentRef.current = false;
      wasFocusedRef.current = true;
      window.requestAnimationFrame(() => normalizeSelectionRef.current());
    };

    const handleBlur = () => {
      setFocused(false);
      setKeyboardFocus(false);
      keyboardIntentRef.current = false;
    };

    // Text inputs match :focus-visible on pointer focus too, so track the
    // modality ourselves and draw the ring only after Tab.
    React.useEffect(() => {
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Tab") keyboardIntentRef.current = true;
      };
      const onPointerDown = () => {
        keyboardIntentRef.current = false;
        setKeyboardFocus(false);
      };
      document.addEventListener("keydown", onKeyDown, true);
      document.addEventListener("pointerdown", onPointerDown, true);
      return () => {
        document.removeEventListener("keydown", onKeyDown, true);
        document.removeEventListener("pointerdown", onPointerDown, true);
      };
    }, []);

    const resetVisuals = () => {
      invert.jump(0);
      shakeX.jump(0);
      popScale.jump(1);
      strikeScale.jump(0);
      strikeAlpha.jump(0);
      wave.jump(0);
    };

    const resetInternal = () => {
      verifyTokenRef.current += 1;
      clearTransitionTimers();
      setClearing(false);
      setStaggerBatch(false);
      setInternalStatus("idle");
      resetVisuals();
      commitRef.current("");
      setSelection({ start: 0, end: 0 });
      if (!disabled) {
        inputRef.current?.focus();
        placeCaretRef.current(0);
      }
    };

    const fillInternal = (nextCode: string) => {
      verifyTokenRef.current += 1;
      clearTransitionTimers();
      setClearing(false);
      setInternalStatus("idle");
      resetVisuals();

      const next = sanitizeCode(nextCode, type).slice(0, total);
      const previous = codeRef.current;
      if (next.length - previous.length > 1) {
        markBatchRef.current();
      }
      commitRef.current(next);

      if (
        previous.length === total &&
        next.length === total &&
        next !== previous
      ) {
        handleCompleteRef.current(next);
      }

      if (!disabled) {
        inputRef.current?.focus();
        placeCaretRef.current(
          next.length >= total ? Math.max(0, total - 1) : next.length,
        );
      }
    };

    const triggerSuccessInternal = () => {
      if (disabled) return;
      verifyTokenRef.current += 1;
      setClearing(false);
      if (!isStatusControlled) setInternalStatus("success");
    };

    const triggerErrorInternal = () => {
      if (disabled) return;
      verifyTokenRef.current += 1;
      setClearing(false);
      if (!isStatusControlled) setInternalStatus("error");
    };

    const latestApiRef = React.useRef({
      reset: resetInternal,
      fill: fillInternal,
      triggerSuccess: triggerSuccessInternal,
      triggerError: triggerErrorInternal,
    });
    latestApiRef.current = {
      reset: resetInternal,
      fill: fillInternal,
      triggerSuccess: triggerSuccessInternal,
      triggerError: triggerErrorInternal,
    };

    const handleRef = React.useRef<OtpInputHandle>({
      focus: () => inputRef.current?.focus(),
      reset: () => latestApiRef.current.reset(),
      fill: (nextCode) => latestApiRef.current.fill(nextCode),
      triggerSuccess: () => latestApiRef.current.triggerSuccess(),
      triggerError: () => latestApiRef.current.triggerError(),
    });

    React.useImperativeHandle(ref, () => handleRef.current, []);

    const idleLabel =
      labels?.idle ?? `Enter the ${total}-digit code`;
    const unit = type === "numeric" ? "digit" : "character";
    const helpText = `${idleLabel.replace(/[.!?]\s*$/, "")}. Use arrow keys to move between ${unit}s.`;
    const captionText =
      status === "verifying"
        ? labels?.verifying ?? "Checking…"
        : status === "success"
          ? labels?.success ?? "Verified"
          : status === "error"
            ? labels?.error ?? "Wrong code. Try again."
            : idleLabel;

    const showActive = focused && !isLocked && !isMerged;
    const radius = cellHeight * CELL_RADIUS_FACTOR;

    return (
      <div
        data-keyboard-focus={keyboardFocus ? "true" : "false"}
        className={cn(
          "otp-root flex flex-col items-center",
          disabled && "opacity-45",
          className,
        )}
      >
        <div
          className="relative flex items-center justify-center"
          style={{ width: reserved, height: cellHeight }}
        >
          <motion.div
            className="otp-cluster relative flex items-center"
            style={{
              x: shakeX,
              scale: popScale,
              scaleX: flashScaleX,
              scaleY: flashScaleY,
            }}
          >
            <div className="relative flex items-center" style={{ height: cellHeight }}>
              <div className="flex items-center">
                {safeGroups.map((cellCount, groupIndex) => (
                  <React.Fragment key={`group-${groupIndex}`}>
                    {groupIndex > 0 ? (
                      <OtpSeparator
                        separator={separator}
                        gapWidth={groupGapValue}
                        height={cellHeight}
                        dashWidth={dashWidth}
                        dashThickness={dashThickness}
                        dotSize={dotSize}
                        merge={merge}
                      />
                    ) : null}
                    <motion.div
                      className="relative flex items-center"
                      style={{ columnGap: cellGap }}
                    >
                      {/* One pan per group rather than one across the cluster: the group gap
                          stays transparent, so nothing sits behind the separator. */}
                      <motion.div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0"
                        style={{
                          backgroundColor: "var(--otp-cell)",
                          opacity: groupPan,
                          borderTopLeftRadius: groupIndex === 0 ? radius : 0,
                          borderBottomLeftRadius: groupIndex === 0 ? radius : 0,
                          borderTopRightRadius:
                            groupIndex === safeGroups.length - 1 ? radius : 0,
                          borderBottomRightRadius:
                            groupIndex === safeGroups.length - 1 ? radius : 0,
                        }}
                      />
                      {cells
                        .filter((cell) => cell.groupIndex === groupIndex)
                        .map((cell) => {
                          const char = code[cell.index];
                          const isActive =
                            showActive && cell.index === activeIndex;
                          return (
                            <OtpCell
                              key={cell.index}
                              index={cell.index}
                              char={char}
                              total={total}
                              width={cellWidth}
                              height={cellHeight}
                              radius={radius}
                              fontSize={fontSize}
                              dotSize={dotSize}
                              mask={mask}
                              reduce={reduce}
                              isActive={isActive}
                              isFocusCell={
                                focused &&
                                !isLocked &&
                                cell.index === activeIndex
                              }
                              showCaret={
                                isActive && cell.index >= code.length
                              }
                              pan={cellPan}
                              successHidden={status === "success"}
                              errorTint={status === "error"}
                              clearing={clearing}
                              enterDelay={
                                staggerBatch && !reduce
                                  ? cell.index * 0.02
                                  : 0
                              }
                              digitSpring={digitSpring}
                              wave={wave}
                              waveDepth={waveDepth}
                              verifying={status === "verifying" && !reduce}
                              invert={invert}
                              flashDigits={
                                status === "error" && errorStyle === "flash"
                              }
                              registerRef={(index, node) => {
                                cellRefs.current[index] = node;
                              }}
                            />
                          );
                        })}
                    </motion.div>
                  </React.Fragment>
                ))}
              </div>

              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
                style={{
                  borderRadius: radius,
                  backgroundColor:
                    flashToneRef.current === "error"
                      ? "var(--otp-error-fill)"
                      : "var(--otp-success-fill)",
                  opacity: invert,
                }}
              >
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0"
                  style={{
                    width: "30%",
                    background:
                      "linear-gradient(100deg, transparent 0%, var(--otp-sheen) 50%, transparent 100%)",
                    x: sheenX,
                    opacity: sheenOpacity,
                  }}
                />
              </motion.div>

              {status === "error" && errorStyle === "flash" ? (
                // The flash covers the digits, so it marks the miss with a cross. It
                // sits above the digits' own layer and fades with the fill.
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
                  style={{ opacity: invert }}
                >
                  <motion.svg
                    width={26}
                    height={26}
                    viewBox="0 0 24 24"
                    fill="none"
                    initial={
                      reduce ? { opacity: 0 } : { scale: 0.7, opacity: 1 }
                    }
                    animate={{ scale: 1, opacity: 1 }}
                    transition={
                      reduce
                        ? { duration: 0.12, delay: 0.06 }
                        : {
                            type: "spring",
                            stiffness: 420,
                            damping: 19,
                            delay: 0.08,
                          }
                    }
                  >
                    <motion.path
                      d="M7 7 17 17 M17 7 7 17"
                      stroke="#fff"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      initial={{ pathLength: reduce ? 1 : 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{
                        duration: reduce ? 0 : checkDuration,
                        delay: reduce ? 0 : 0.08,
                        ease: "easeOut",
                      }}
                    />
                  </motion.svg>
                </motion.div>
              ) : null}

              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 top-1/2 z-30"
                style={{
                  height: 2,
                  marginTop: -1,
                  backgroundColor: "var(--otp-ink)",
                  transformOrigin: "0% 50%",
                  scaleX: strikeScale,
                  opacity: strikeAlpha,
                }}
              />

              {status === "success" ? (
                // Tied to the fill's own value, so the check and the word leave
                // with the green instead of sitting on a bare surface.
                <motion.div
                  className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center"
                  style={{ opacity: invert }}
                >
                  <motion.svg
                    aria-hidden="true"
                    width={26}
                    height={26}
                    viewBox="0 0 24 24"
                    fill="none"
                    initial={reduce ? { opacity: 0 } : { scale: 0.7, opacity: 1 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={
                      reduce
                        ? { duration: 0.12, delay: 0.08 }
                        : {
                            type: "spring",
                            stiffness: 360,
                            damping: 18,
                            delay: 0.12,
                          }
                    }
                  >
                    <motion.path
                      d="M5 12.5 10 17.5 19 7.5"
                      stroke="#fff"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      initial={{ pathLength: reduce ? 1 : 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{
                        duration: reduce ? 0 : checkDuration,
                        delay: reduce ? 0 : 0.12,
                        ease: "easeOut",
                      }}
                    />
                  </motion.svg>
                </motion.div>
              ) : null}
            </div>
          </motion.div>

          <Input
            ref={inputRef}
            value={code}
            onChange={handleInput}
            onPaste={handlePaste}
            onKeyDown={handleKeyDown}
            onPointerDown={handlePointerDown}
            onFocus={handleFocus}
            onBlur={handleBlur}
            // Input's props leave out onSelect; it rides on the rendered element.
            render={<input data-cuelume-type="" onSelect={normalizeSelection} />}
            autoComplete="one-time-code"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode={type === "numeric" ? "numeric" : "text"}
            maxLength={total}
            disabled={disabled}
            readOnly={isLocked}
            aria-label="One-time code"
            aria-describedby={helpId}
            aria-invalid={status === "error" || undefined}
            className="absolute inset-0 z-50 h-full w-full cursor-text appearance-none bg-transparent p-0 text-center text-transparent opacity-0 outline-none"
            style={{
              fontSize: Math.max(16, fontSize),
              caretColor: "transparent",
            }}
          />
        </div>

        <div className="mt-5 w-full">
          <OtpCaption text={captionText} reduce={reduce} />
        </div>

        <span id={helpId} className="sr-only">
          {helpText}
        </span>
        <span
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {announcement}
        </span>
      </div>
    );
  },
);

OtpInput.displayName = "OtpInput";

export default OtpInput;
