"use client";

import { Trash2 } from "../../icons/nucleo";
import * as React from "react";
import {
  animate,
  motion,
  useMotionValue,
  useTransform,
  type AnimationPlaybackControls,
} from "framer-motion";

import type { Task, TaskListDials, TaskListLabels } from "./types";
import {
  buildPenTiming,
  dotPoseAt,
  spanPhase,
  strikeEase,
  sweepClips,
  type DotPose,
  type PenTiming,
  type RowGeometry,
} from "./penMotion";
import { PenCheckbox } from "./PenCheckbox";
import { InkStrike } from "./InkStrike";
import { Button } from "@ui-sdk/react/button";

type TaskRowProps = {
  ref?: React.Ref<HTMLLIElement>;
  task: Task;
  dials: TaskListDials;
  labels: TaskListLabels;
  reduced: boolean;
  onToggle: (task: Task, done: boolean) => void;
  onDelete: (task: Task) => void;
  onSequenceEnd: (id: string) => void;
  onMoveFocus: (id: string, delta: number) => void;
  registerInput: (id: string, element: HTMLElement | null) => void;
};

const ROW_PADDING = 10;
const CHECK_GAP = 12;

// How far the pen tip lengthens along its travel and thins across it. The two
// roughly preserve its area, so the dot reads as one blob of ink rather than a
// circle being scaled.
const DOT_LEAN = 0.55;
const DOT_THIN = 0.38;

function penInput(dials: TaskListDials, labelWidth: number, reduced: boolean) {
  return {
    speed: dials.speed,
    fill: dials.fillDur,
    check: dials.checkDur,
    hop: dials.hopDur,
    strikeSpeed: dials.strikeSpeed,
    strikeMin: dials.strikeMin,
    strikeMax: dials.strikeMax,
    overlap: dials.overlap,
    labelWidth,
    reduced,
  };
}

export function TaskRow({
  ref,
  task,
  dials,
  labels,
  reduced,
  onToggle,
  onDelete,
  onSequenceEnd,
  onMoveFocus,
  registerInput,
}: TaskRowProps) {
  const rowRef = React.useRef<HTMLDivElement>(null);
  const boxRef = React.useRef<HTMLSpanElement>(null);
  const titleRef = React.useRef<HTMLSpanElement>(null);

  const seq = useMotionValue(task.done ? 1 : 0);
  const dotGate = useMotionValue(1);
  // Which way the sequence is running: the tip leans into the check going
  // forward, and into the undo coming back.
  const travel = useMotionValue(1);
  const targetRef = React.useRef<0 | 1>(task.done ? 1 : 0);
  const runningRef = React.useRef<AnimationPlaybackControls | null>(null);
  const runToken = React.useRef(0);
  const [reordering, setReordering] = React.useState(false);
  const [titleWidth, setTitleWidth] = React.useState(0);
  const [inkVisible, setInkVisible] = React.useState(task.done);

  const cfgRef = React.useRef({ dials, reduced });
  cfgRef.current = { dials, reduced };

  const handlersRef = React.useRef({ onSequenceEnd });
  handlersRef.current = { onSequenceEnd };

  const geometryRef = React.useRef<RowGeometry>({
    boxLeft: ROW_PADDING,
    boxTop: 15,
    boxSize: dials.checkboxSize,
    titleLeft: ROW_PADDING + dials.checkboxSize + CHECK_GAP,
    titleWidth: 160,
    titleCenterY: dials.rowHeight / 2,
  });

  const timingRef = React.useRef<PenTiming>(
    buildPenTiming(penInput(dials, 160, reduced)),
  );

  const measure = React.useCallback(() => {
    const row = rowRef.current;
    const box = boxRef.current;
    const title = titleRef.current;
    if (!row || !box || !title) return;

    const rowRect = row.getBoundingClientRect();
    const boxRect = box.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    if (!boxRect.width || !titleRect.width) return;

    // Rects include any scale from an ancestor; normalize back to layout px so
    // the dot geometry and the ink strike never inherit a transient zoom.
    const scaleX = row.offsetWidth > 0 ? rowRect.width / row.offsetWidth : 1;
    const scaleY = row.offsetHeight > 0 ? rowRect.height / row.offsetHeight : 1;
    const titleWidth = titleRect.width / scaleX;

    geometryRef.current = {
      boxLeft: (boxRect.left - rowRect.left) / scaleX,
      boxTop: (boxRect.top - rowRect.top) / scaleY,
      boxSize: boxRect.width / scaleX,
      titleLeft: (titleRect.left - rowRect.left) / scaleX,
      titleWidth,
      titleCenterY:
        (titleRect.top - rowRect.top + titleRect.height / 2) / scaleY,
    };
    setTitleWidth((current) =>
      Math.abs(current - titleWidth) > 0.5 ? titleWidth : current,
    );
    const current = cfgRef.current;
    timingRef.current = buildPenTiming(
      penInput(current.dials, titleRect.width, current.reduced),
    );
  }, []);

  // Synchronous first read so the dot never starts from stale geometry.
  React.useLayoutEffect(() => {
    measure();
  }, [measure]);

  // Keep the snapshot current while the row is idle. Never measure mid-frame.
  React.useEffect(() => {
    const row = rowRef.current;
    const title = titleRef.current;
    if (!row || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (runningRef.current) return;
      measure();
    });
    observer.observe(row);
    if (title) observer.observe(title);
    return () => observer.disconnect();
  }, [measure]);

  React.useEffect(() => {
    measure();
  }, [
    measure,
    dials.checkboxSize,
    dials.rowHeight,
    dials.titleSize,
    dials.padding,
  ]);

  const runSequence = React.useCallback(
    (direction: 0 | 1) => {
      if (targetRef.current === direction) return;
      targetRef.current = direction;
      // The dot rides the same timeline backwards while a row is un-checked.
      dotGate.set(1);
      travel.set(direction === 1 ? 1 : -1);
      setInkVisible(true);
      if (direction === 1) measure();

      const token = ++runToken.current;
      runningRef.current?.stop();
      runningRef.current = null;

      const remaining = Math.abs(direction - seq.get());
      if (remaining < 0.0005) {
        if (direction === 0) setInkVisible(false);
        if (direction === 1) handlersRef.current.onSequenceEnd(task.id);
        return;
      }

      const { dials: currentDials } = cfgRef.current;
      const base =
        direction === 1
          ? timingRef.current.totalSeconds
          : Math.max(0.05, currentDials.undoDuration);

      runningRef.current = animate(seq, direction, {
        duration: Math.max(0.02, base * remaining),
        ease: "linear",
        onComplete: () => {
          if (token !== runToken.current) return;
          runningRef.current = null;
          if (direction === 0) setInkVisible(false);
          handlersRef.current.onSequenceEnd(task.id);
        },
      });
    },
    [measure, seq, task.id, dotGate, travel],
  );

  // Programmatic changes (Complete all, a controlled parent...) animate too.
  React.useEffect(() => {
    const desired = task.done ? 1 : 0;
    if (desired === targetRef.current) return;
    runSequence(desired);
  }, [task.done, runSequence]);

  // Deleting a row mid-sequence stops its animation.
  React.useEffect(
    () => () => {
      runToken.current += 1;
      runningRef.current?.stop();
      runningRef.current = null;
    },
    [],
  );

  const handleChange = (next: boolean) => {
    runSequence(next ? 1 : 0);
    onToggle(task, next);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Delete") {
      event.preventDefault();
      onDelete(task);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      onMoveFocus(task.id, event.key === "ArrowDown" ? 1 : -1);
    }
  };

  const registerInputRef = React.useCallback(
    (element: HTMLButtonElement | null) => registerInput(task.id, element),
    [registerInput, task.id],
  );

  const fillP = useTransform(seq, (value) =>
    spanPhase(value, timingRef.current.fill),
  );
  const checkP = useTransform(seq, (value) =>
    spanPhase(value, timingRef.current.check),
  );
  const strikeP = useTransform(seq, (value) =>
    strikeEase(cfgRef.current.dials.strikeEase)(
      spanPhase(value, timingRef.current.strike),
    ),
  );

  const sweep = dials.sweepText && !reduced;
  const doneClip = useTransform(strikeP, (p) => sweepClips(p).done);
  const baseClip = useTransform(strikeP, (p) => sweepClips(p).base);
  const doneOpacity = useTransform(strikeP, (p) => (sweep ? 1 : p));

  const dot = useTransform(
    [seq, dotGate, travel],
    ([latestSeq, gate, direction]: number[]) => {
      const current = cfgRef.current;
      const pose = dotPoseAt(
        latestSeq,
        timingRef.current,
        geometryRef.current,
        {
          showDot: current.dials.showDot,
          reduced: current.reduced,
          hopArc: current.dials.hopArc,
          flick: current.dials.flick,
          strikePad: current.dials.strikePad,
          strikeEaseName: current.dials.strikeEase,
          gate,
        },
      ) satisfies DotPose;
      // Reversing un-checks run the same path backwards, so the lean has to
      // flip with them.
      return direction < 0 && pose.stretch > 0
        ? { ...pose, angle: pose.angle + 180 }
        : pose;
    },
  );
  const dotX = useTransform(dot, (value) => value.x);
  const dotY = useTransform(dot, (value) => value.y);
  const dotOpacity = useTransform(dot, (value) => value.opacity);
  const dotAngle = useTransform(dot, (value) => value.angle);
  const dotScaleX = useTransform(
    dot,
    (value) => value.scale * (1 + DOT_LEAN * value.stretch),
  );
  const dotScaleY = useTransform(
    dot,
    (value) => value.scale * (1 - DOT_THIN * value.stretch),
  );
  // The blob grows behind the tip rather than around it, so it trails the
  // stroke like a wet nib instead of swelling in place.
  const dotLag = useTransform(
    dot,
    (value) =>
      -value.stretch * DOT_LEAN * cfgRef.current.dials.dotSize * 0.45,
  );

  const showDot = dials.showDot && !reduced;
  /* Monochrome pen: the cursor is the row's ink, so it reads in both themes
     without borrowing the brand colour. */
  const inkColor = dials.dotColor || "var(--tl-text)";

  // A removed row only fades: sliding it sideways would make the trash column read
  // as if the row were being flung past it.
  return (
    <motion.li
      ref={ref}
      layout="position"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{
        opacity: 0,
        transition: {
          duration: reduced ? 0.12 : dials.exitDuration,
          ease: "easeOut",
        },
      }}
      transition={
        reduced
          ? {
              layout: { duration: 0.12, ease: "easeOut" },
              opacity: { duration: 0.12 },
              y: { duration: 0.12 },
            }
          : {
              layout: {
                type: "spring",
                stiffness: dials.reorderStiffness,
                damping: dials.reorderDamping,
                mass: dials.reorderMass,
              },
              opacity: { duration: 0.18, ease: "easeOut" },
              y: { duration: 0.18, ease: "easeOut" },
            }
      }
      onLayoutAnimationStart={() => setReordering(true)}
      onLayoutAnimationComplete={() => setReordering(false)}
      className="relative"
      style={{ zIndex: reordering ? 2 : 1 }}
      data-task-id={task.id}
    >
      <div
        ref={rowRef}
        className="tl-row group relative flex cursor-pointer items-center rounded-[14px] px-[10px] transition-colors duration-150 hover:bg-[var(--tl-row-hover)]"
        style={{ height: dials.rowHeight }}
      >
        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
          <span ref={boxRef} className="inline-flex">
            <PenCheckbox
              checked={task.done}
              size={dials.checkboxSize}
              strokeWidth={dials.checkStroke}
              fill={fillP}
              check={checkP}
              reduced={reduced}
              showHoverGhost={!task.done}
              inputRef={registerInputRef}
              onCheckedChange={handleChange}
              onKeyDown={handleKeyDown}
            />
          </span>

          <span className="relative min-w-0 flex-1">
            <span
              ref={titleRef}
              className="relative inline-block max-w-full cursor-pointer select-none whitespace-nowrap align-middle"
              style={{ fontSize: dials.titleSize, lineHeight: 1.35 }}
              title={task.title}
            >
              <motion.span
                className="block truncate"
                style={{ color: "var(--tl-text)", clipPath: baseClip }}
              >
                {task.title}
              </motion.span>
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 block truncate"
                style={{
                  color: "var(--tl-done)",
                  clipPath: doneClip,
                  opacity: doneOpacity,
                }}
              >
                {task.title}
              </motion.span>
              {inkVisible ? (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-0 top-[54%] block -translate-y-1/2"
                  style={{
                    width: titleWidth + dials.strikePad,
                    opacity: titleWidth > 0 ? 1 : 0,
                  }}
                >
                  <InkStrike
                    width={titleWidth + dials.strikePad}
                    thickness={dials.strikeThickness}
                    progress={strikeP}
                    className="block"
                  />
                </span>
              ) : null}
            </span>
          </span>
        </label>

        <Button
          aria-label={labels.deleteTask(task.title)}
          onClick={() => onDelete(task)}
          className="tl-delete relative ml-1 grid size-8 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 hover:bg-[var(--tl-chip-hover)] hover:text-[var(--tl-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--tl-accent)]"
          render={<motion.button whileTap={{ scale: 0.9 }} transition={{ type: "spring", stiffness: 500, damping: 30 }} style={{ color: "var(--tl-muted)" }} />}
        >
          <Trash2 size={18} strokeWidth={1.5} aria-hidden="true" />
        </Button>

        {showDot ? (
          <motion.span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 z-30 block"
            style={{
              width: dials.dotSize,
              height: dials.dotSize,
              marginLeft: -dials.dotSize / 2,
              marginTop: -dials.dotSize / 2,
              x: dotX,
              y: dotY,
              rotate: dotAngle,
              opacity: dotOpacity,
            }}
          >
            {/* Body and flecks are absolutely sized against the dot — without
                geometry the cursor is only an empty box. The squashed wrapper
                is rotated by the parent, so the blob always stretches along
                the path it is drawing. */}
            <motion.span
              className="absolute inset-0"
              style={{ x: dotLag, scaleX: dotScaleX, scaleY: dotScaleY }}
            >
              <span
                className="tl-ink__body absolute inset-0 rounded-full"
                style={{ background: inkColor }}
              />
              <span
                className="tl-ink__fleck absolute rounded-full"
                style={{
                  background: inkColor,
                  left: "76%",
                  top: "4%",
                  width: "30%",
                  height: "26%",
                }}
              />
              <span
                className="tl-ink__fleck absolute rounded-full"
                style={{
                  background: inkColor,
                  left: "-4%",
                  top: "70%",
                  width: "22%",
                  height: "18%",
                  opacity: 0.6,
                }}
              />
            </motion.span>
          </motion.span>
        ) : null}
      </div>

    </motion.li>
  );
}
