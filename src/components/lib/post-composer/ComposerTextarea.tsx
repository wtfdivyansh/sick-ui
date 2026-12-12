"use client";

import * as React from "react";
import {
  motion,
  useFollowValue,
  useMotionValue,
  useTransform,
} from "motion/react";
import type { MotionStyle, MotionValue } from "motion/react";
import { useMeasuredSize } from "./useMeasuredSize";
import type { CountMode } from "./charCount";
import { springOptions, type SpringDials } from "./config";
import { Textarea } from "@ui-sdk/react/textarea";

export type ComposerTextareaProps = {
  value: string;
  onChange: (next: string, composing: boolean) => void;
  textareaRef: React.RefObject<HTMLTextAreaElement | null>;
  textTarget: MotionValue<number>;
  textH: MotionValue<number>;
  fontSize: number;
  lineHeight: number;
  minRows: number;
  maxRows: number;
  fadeSize: number;
  fadeSpring: SpringDials;
  closeSize: number;
  placeholder: string;
  ariaLabel: string;
  describedBy: string;
  invalid: boolean;
  readOnly: boolean;
  submitShortcut: "mod-enter" | "none";
  onSubmitShortcut: () => void;
  onPasteFiles: (files: File[]) => void;
  excessive: boolean;
  validText: string;
  excessText: string;
  highlightExcess: boolean;
  countMode: CountMode;
  reducedMotion: boolean;
};

const MASK_IMAGE =
  "linear-gradient(to bottom, transparent 0, #000 var(--fade-top, 0px), #000 calc(100% - var(--fade-bottom, 0px)), transparent 100%)";

export function ComposerTextarea({
  value,
  onChange,
  textareaRef,
  textTarget,
  textH,
  fontSize,
  lineHeight,
  minRows,
  maxRows,
  fadeSize,
  fadeSpring,
  closeSize,
  placeholder,
  ariaLabel,
  describedBy,
  invalid,
  readOnly,
  submitShortcut,
  onSubmitShortcut,
  onPasteFiles,
  excessive,
  validText,
  excessText,
  highlightExcess,
  countMode,
  reducedMotion,
}: ComposerTextareaProps) {
  const lineH = fontSize * lineHeight;
  const minTextH = minRows * lineH;
  const maxTextH = maxRows * lineH;

  const mirrorRef = React.useRef<HTMLDivElement | null>(null);
  const backdropRef = React.useRef<HTMLDivElement | null>(null);
  const composingRef = React.useRef(false);

  const [overflowing, setOverflowing] = React.useState(false);

  useMeasuredSize(mirrorRef, undefined, {
    onChange: (height) => {
      const clamped = Math.min(Math.max(height, minTextH), maxTextH);
      textTarget.set(clamped);
      setOverflowing(height > maxTextH + 0.5);
    },
  });

  React.useLayoutEffect(() => {
    const element = mirrorRef.current;
    if (!element) return;
    const height = element.getBoundingClientRect().height;
    textTarget.set(Math.min(Math.max(height, minTextH), maxTextH));
    setOverflowing(height > maxTextH + 0.5);
  }, [fontSize, lineHeight, minRows, maxRows, textTarget, minTextH, maxTextH]);

  const fadeTopSource = useMotionValue(0);
  const fadeBottomSource = useMotionValue(0);
  const fadeTop = useFollowValue(
    fadeTopSource,
    springOptions(fadeSpring, reducedMotion),
  );
  const fadeBottom = useFollowValue(
    fadeBottomSource,
    springOptions(fadeSpring, reducedMotion),
  );
  const fadeTopPx = useTransform(fadeTop, (value) => `${value}px`);
  const fadeBottomPx = useTransform(fadeBottom, (value) => `${value}px`);

  const updateFades = React.useCallback(() => {
    const element = textareaRef.current;
    if (!element) {
      fadeTopSource.set(0);
      fadeBottomSource.set(0);
      return;
    }
    const max = element.scrollHeight - element.clientHeight;
    let top = 0;
    let bottom = 0;
    if (max > 1) {
      top =
        Math.min(1, Math.max(0, element.scrollTop / Math.max(1, fadeSize))) *
        fadeSize;
      bottom =
        Math.min(
          1,
          Math.max(0, (max - element.scrollTop) / Math.max(1, fadeSize)),
        ) * fadeSize;
    }
    fadeTopSource.set(top);
    fadeBottomSource.set(bottom);
    if (backdropRef.current) {
      backdropRef.current.scrollTop = element.scrollTop;
    }
  }, [fadeSize, fadeTopSource, fadeBottomSource, textareaRef]);

  React.useEffect(() => {
    updateFades();
  }, [value, fontSize, lineHeight, maxRows, updateFades]);

  React.useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    const observer = new ResizeObserver(updateFades);
    observer.observe(element);
    return () => observer.disconnect();
  }, [updateFades, textareaRef]);

  const showExcess = excessive && highlightExcess;

  const sharedTextStyle: React.CSSProperties = {
    fontSize,
    lineHeight,
    paddingRight: closeSize + 8,
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
    fontFamily: "inherit",
    fontWeight: 400,
    letterSpacing: "inherit",
    boxSizing: "border-box",
  };

  return (
    <motion.div
      className="relative w-full"
      style={{
        height: textH,
        maskImage: MASK_IMAGE,
        WebkitMaskImage: MASK_IMAGE,
        ["--fade-top" as string]: fadeTopPx,
        ["--fade-bottom" as string]: fadeBottomPx,
      } as MotionStyle}
    >
      <div
        ref={mirrorRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 w-full"
        style={{ ...sharedTextStyle, visibility: "hidden" }}
      >
        {value}
        {"\u200b"}
      </div>

      {showExcess ? (
        <div
          ref={backdropRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
          style={{ color: "transparent" }}
        >
          <div className="w-full" style={sharedTextStyle}>
            {validText}
            <mark className="pc-excess">{excessText}</mark>
          </div>
        </div>
      ) : null}

      <Textarea
        ref={textareaRef}
        rows={1}
        aria-label={ariaLabel}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        spellCheck
        autoComplete="off"
        readOnly={readOnly}
        placeholder={placeholder}
        value={value}
        onChange={(event) =>
          onChange(event.target.value, composingRef.current)
        }
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onScroll={updateFades}
        onPaste={(event) => {
          const files = Array.from(event.clipboardData?.files ?? []);
          if (files.length === 0) return;
          event.preventDefault();
          onPasteFiles(files);
        }}
        onKeyDown={(event) => {
          if (submitShortcut !== "mod-enter") return;
          if (event.key !== "Enter") return;
          if (!event.metaKey && !event.ctrlKey) return;
          if (composingRef.current || event.nativeEvent.isComposing) return;
          event.preventDefault();
          onSubmitShortcut();
        }}
        data-count-mode={countMode}
        className="pc-textarea relative block w-full resize-none border-0 bg-transparent p-0 text-[var(--pc-ink)] outline-none"
        render={
          <motion.textarea
            style={{
              ...sharedTextStyle,
              height: textH,
              caretColor: "var(--pc-ink)",
              overflowY: overflowing ? "auto" : "hidden",
            }}
          />
        }
      />
    </motion.div>
  );
}
