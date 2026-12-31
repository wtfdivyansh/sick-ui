"use client";

import { play as cue } from "@anaarsonist/ruido";
import { useBind } from "@anaarsonist/ruido/react";
import * as React from "react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "framer-motion";
import {
  defaultTaskListLabels,
  taskListDefaults,
  type Task,
  type TaskListDials,
  type TaskListHandle,
  type TaskListLabels,
  type TaskListProps,
} from "./types";
import { buildPenTiming } from "./penMotion";
import { useCelebratingTasks, useTaskOrder } from "./useTaskOrder";
import { useMeasuredHeight } from "./useMeasuredHeight";
import { TaskRow } from "./TaskRow";
import { NewTaskRow } from "./NewTaskRow";
import { ProgressMeter } from "./ProgressMeter";
import { cn } from "../../../lib/utils";
import { Button } from "@ui-sdk/react/button";

const TOKENS = [
  "[--tl-card:var(--ground)]",
  "[--tl-text:var(--content)]",
  "[--tl-done:var(--content-faint)]",
  "[--tl-muted:var(--content-faint)]",
  "[--tl-accent:var(--invert)]",
  "[--tl-ring:var(--edge-strong)]",
  "[--tl-ring-hover:var(--content)]",
  "[--tl-row-hover:var(--control)]",
  "[--tl-chip-bg:var(--control)]",
  "[--tl-chip-hover:color-mix(in_srgb,var(--content)_9%,transparent)]",
  "[--tl-track:color-mix(in_srgb,var(--content)_12%,transparent)]",
  "[--tl-sheen:color-mix(in_srgb,var(--ground)_58%,transparent)]",
].join(" ");

const ADD_FOCUS = "__add-focus__";
const ROW_PADDING = 10;

function resolveDials(props: TaskListProps): TaskListDials {
  const dials: TaskListDials = { ...taskListDefaults };
  const target = dials as unknown as Record<string, unknown>;
  const source = props as unknown as Record<string, unknown>;
  for (const key of Object.keys(taskListDefaults)) {
    const value = source[key];
    if (value !== undefined) target[key] = value;
  }
  return dials;
}

function makeId() {
  return `task-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 7)}`;
}

export const TaskList = React.forwardRef<TaskListHandle, TaskListProps>(
  function TaskList(props, ref) {
    useBind();
    const dials = resolveDials(props);
    const dialsRef = React.useRef(dials);
    dialsRef.current = dials;

    const labels: TaskListLabels = React.useMemo(
      () => ({ ...defaultTaskListLabels, ...props.labels }),
      [props.labels],
    );

    const callbacks = React.useRef(props);
    callbacks.current = props;

    const reduced = useReducedMotion() ?? false;

    /* ----------------------------- tasks state ----------------------------- */

    const controlled = props.tasks !== undefined;
    const controlledRef = React.useRef(controlled);
    controlledRef.current = controlled;

    const [internalTasks, setInternalTasks] = React.useState<Task[]>(
      () => props.defaultTasks ?? [],
    );
    const tasks = props.tasks ?? internalTasks;
    const tasksRef = React.useRef(tasks);
    tasksRef.current = tasks;

    const initialTasksRef = React.useRef<Task[]>(
      props.tasks ?? props.defaultTasks ?? [],
    );

    const updateTasks = React.useCallback((next: Task[]) => {
      tasksRef.current = next;
      if (!controlledRef.current) setInternalTasks(next);
      callbacks.current.onTasksChange?.(next);
    }, []);

    /* ------------------------------ ordering ------------------------------- */

    const failsafeMs =
      buildPenTiming({
        speed: dials.speed,
        fill: dials.fillDur,
        check: dials.checkDur,
        hop: dials.hopDur,
        strikeSpeed: dials.strikeSpeed,
        strikeMin: dials.strikeMin,
        strikeMax: dials.strikeMax,
        overlap: dials.overlap,
        labelWidth: 320,
        reduced,
      }).totalSeconds *
        1000 +
      1000;

    const { celebrating, mark, release } = useCelebratingTasks({ failsafeMs });

    // Rows that are un-checking stay in their settled slot until the reverse
    // sequence finishes, then glide back to the open list.
    const [holding, setHolding] = React.useState<Set<string>>(() => new Set());
    const holdTimers = React.useRef(new Map<string, number>());
    const hold = React.useCallback((id: string, ms: number) => {
      setHolding((current) => {
        if (current.has(id)) return current;
        const next = new Set(current);
        next.add(id);
        return next;
      });
      const existing = holdTimers.current.get(id);
      if (existing !== undefined) window.clearTimeout(existing);
      holdTimers.current.set(
        id,
        window.setTimeout(() => {
          holdTimers.current.delete(id);
          setHolding((current) => {
            if (!current.has(id)) return current;
            const next = new Set(current);
            next.delete(id);
            return next;
          });
        }, ms),
      );
    }, []);
    const unhold = React.useCallback((id: string) => {
      const existing = holdTimers.current.get(id);
      if (existing !== undefined) {
        window.clearTimeout(existing);
        holdTimers.current.delete(id);
      }
      setHolding((current) => {
        if (!current.has(id)) return current;
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, []);
    React.useEffect(
      () => () => {
        for (const timer of holdTimers.current.values())
          window.clearTimeout(timer);
        holdTimers.current.clear();
      },
      [],
    );

    const { open, settled, ordered } = useTaskOrder(
      tasks,
      celebrating,
      dials.doneSort,
      holding,
    );

    // Catch checks that arrive from the outside (controlled parents, reset...).
    const previousDone = React.useRef(new Map<string, boolean>());
    React.useEffect(() => {
      const previous = previousDone.current;
      const next = new Map<string, boolean>();
      for (const task of tasks) {
        const was = previous.get(task.id);
        next.set(task.id, task.done);
        if (was === false && task.done) mark(task.id);
        else if (was === true && !task.done) release(task.id);
      }
      previousDone.current = next;
    }, [tasks, mark, release]);

    // A finished sequence settles after the move delay.
    const settleTimers = React.useRef(new Map<string, number>());
    const handleSequenceEnd = React.useCallback(
      (id: string) => {
        const existing = settleTimers.current.get(id);
        if (existing !== undefined) window.clearTimeout(existing);
        settleTimers.current.set(
          id,
          window.setTimeout(
            () => {
              settleTimers.current.delete(id);
              release(id);
            },
            Math.max(0, dialsRef.current.moveDelay),
          ),
        );
        unhold(id);
      },
      [release, unhold],
    );

    React.useEffect(
      () => () => {
        for (const timer of settleTimers.current.values())
          window.clearTimeout(timer);
        settleTimers.current.clear();
      },
      [],
    );

    /* --------------------------- announcements ----------------------------- */

    const [liveMessage, setLiveMessage] = React.useState("");
    const queue = React.useRef<string[]>([]);
    const flushTimer = React.useRef<number | null>(null);
    const announce = React.useCallback((message: string) => {
      if (!message) return;
      queue.current.push(message);
      if (flushTimer.current !== null) return;
      flushTimer.current = window.setTimeout(() => {
        flushTimer.current = null;
        const text = queue.current.join(". ");
        queue.current = [];
        if (text) setLiveMessage(text);
      }, 300);
    }, []);

    React.useEffect(
      () => () => {
        if (flushTimer.current !== null) window.clearTimeout(flushTimer.current);
      },
      [],
    );

    /* ------------------------------- counts -------------------------------- */

    const settledDone = settled.filter((task) => task.done).length;
    const checkedCount = tasks.filter((task) => task.done).length;
    const progressDone =
      dials.progressSync === "onSettle" ? settledDone : checkedCount;
    const isAllDone = tasks.length > 0 && progressDone === tasks.length;

    const allDoneRef = React.useRef(false);
    const allDoneInitialised = React.useRef(false);
    React.useEffect(() => {
      if (!allDoneInitialised.current) {
        allDoneInitialised.current = true;
        allDoneRef.current = isAllDone;
        return;
      }
      if (isAllDone && !allDoneRef.current) {
        callbacks.current.onAllDone?.();
        announce(labels.announceAllDone);
      }
      allDoneRef.current = isAllDone;
    }, [isAllDone, announce, labels.announceAllDone]);

    /* ------------------------------- header -------------------------------- */

    const [composerOpen, setComposerOpen] = React.useState(false);
    const addButtonRef = React.useRef<HTMLButtonElement>(null);

    /* ------------------------------- height -------------------------------- */

    const contentRef = React.useRef<HTMLDivElement>(null);
    const targetHeight = useMotionValue(0);
    const height = useSpring(targetHeight, {
      stiffness: reduced ? 620 : dials.heightStiffness,
      damping: reduced ? 46 : dials.heightDamping,
      mass: reduced ? 0.5 : dials.heightMass,
    });
    useMeasuredHeight(
      contentRef,
      targetHeight,
      () => height.jump(targetHeight.get()),
      [
        dials.padding,
        dials.rowHeight,
        dials.titleSize,
        dials.checkboxSize,
        dials.cardWidth,
        dials.progressPosition,
        dials.progressStyle,
        dials.checkboxSize,
      ],
    );

    /* ---------------------------- focus plumbing --------------------------- */

    const inputs = React.useRef(new Map<string, HTMLElement>());
    const pendingFocus = React.useRef<string | null>(null);
    const registerInput = React.useCallback(
      (id: string, element: HTMLElement | null) => {
        if (element) inputs.current.set(id, element);
        else inputs.current.delete(id);
      },
      [],
    );

    React.useEffect(() => {
      const target = pendingFocus.current;
      if (!target) return;
      pendingFocus.current = null;
      const frame = window.requestAnimationFrame(() => {
        if (target === ADD_FOCUS) addButtonRef.current?.focus();
        else inputs.current.get(target)?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }, [tasks]);

    const moveFocus = React.useCallback(
      (id: string, delta: number) => {
        const ids = ordered.map((task) => task.id);
        const index = ids.indexOf(id);
        const nextId = ids[index + delta];
        if (nextId) inputs.current.get(nextId)?.focus();
      },
      [ordered],
    );

    /* ------------------------------ mutations ------------------------------ */

    const addTask = React.useCallback(
      (title: string) => {
        const trimmed = title.trim();
        if (!trimmed) return;
        const task: Task = { id: makeId(), title: trimmed, done: false };
        // A new task opens the list, where the eye already is after the composer.
        updateTasks([task, ...tasksRef.current]);
        cue("success", { emphasis: "subtle" });
        callbacks.current.onAdd?.(task);
        announce(labels.announceAdded);
        // One task per click of the plus: close the composer again.
        setComposerOpen(false);
        addButtonRef.current?.focus({ preventScroll: true });
      },
      [announce, labels.announceAdded, updateTasks],
    );

    const handleToggle = React.useCallback(
      (task: Task, next: boolean) => {
        cue("toggle", { pitch: next ? 2 : -2 });
        const now = Date.now();
        const nextTasks = tasksRef.current.map((item) =>
          item.id === task.id
            ? { ...item, done: next, doneAt: next ? now : undefined }
            : item,
        );
        if (next) unhold(task.id);
        else
          hold(
            task.id,
            Math.max(0, dials.undoDuration * 1000) + 600,
          );
        updateTasks(nextTasks);
        if (next) {
          mark(task.id);
          announce(
            labels.announceCompleted(
              task.title,
              nextTasks.filter((item) => item.done).length,
              nextTasks.length,
            ),
          );
        } else {
          release(task.id);
          announce(labels.announceNotDone(task.title));
        }
        callbacks.current.onToggle?.({ ...task, done: next }, next);
      },
      [announce, dials.undoDuration, hold, labels, mark, release, unhold, updateTasks],
    );

    const handleDelete = React.useCallback(
      (task: Task) => {
        const current = tasksRef.current;
        const index = current.findIndex((item) => item.id === task.id);
        if (index === -1) return;

        const displayIds = ordered.map((item) => item.id);
        const displayIndex = displayIds.indexOf(task.id);
        pendingFocus.current =
          displayIds[displayIndex + 1] ??
          displayIds[displayIndex - 1] ??
          ADD_FOCUS;

        updateTasks(current.filter((item) => item.id !== task.id));
        release(task.id);
        callbacks.current.onDelete?.(task);
        announce(labels.announceDeleted(task.title));
      },
      [announce, labels, ordered, release, updateTasks],
    );

    /* ---------------------------- imperative API --------------------------- */

    React.useImperativeHandle(
      ref,
      () => ({
        addTask,
        completeAll() {
          const current = tasksRef.current;
          const now = Date.now();
          const fresh = current.filter((task) => !task.done);
          updateTasks(
            current.map((task) =>
              task.done ? task : { ...task, done: true, doneAt: now },
            ),
          );
          fresh.forEach((task) => mark(task.id));
        },
        uncheckAll() {
          const current = tasksRef.current;
          updateTasks(
            current.map((task) => ({
              ...task,
              done: false,
              doneAt: undefined,
            })),
          );
          current.forEach((task) => release(task.id));
        },
        clearCompleted() {
          const current = tasksRef.current;
          updateTasks(current.filter((task) => !task.done));
          current
            .filter((task) => task.done)
            .forEach((task) => release(task.id));
        },
        reset() {
          const fresh = initialTasksRef.current.map((task) => ({ ...task }));
          updateTasks(fresh);
          tasksRef.current.forEach((task) => release(task.id));
          setComposerOpen(false);
        },
      }),
      [addTask, mark, release, updateTasks],
    );

    /* ------------------------------- render -------------------------------- */

    const progress =
      tasks.length > 0 ? (
        <div className="mb-1.5">
          <ProgressMeter
            total={tasks.length}
            done={progressDone}
            labels={labels}
            progressStyle={dials.progressStyle}
            barHeight={dials.barHeight}
            stiffness={dials.progressStiffness}
            damping={dials.progressDamping}
            showPercent={dials.showPercent}
            reduced={reduced}
          />
        </div>
      ) : null;

    React.useEffect(() => {
      if (!composerOpen) return;
      const handlePointerDown = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (target.closest("[data-composer]") || target.closest("[data-add-task]"))
          return;
        setComposerOpen(false);
      };
      document.addEventListener("pointerdown", handlePointerDown);
      return () => document.removeEventListener("pointerdown", handlePointerDown);
    }, [composerOpen]);

    const showEmpty = tasks.length === 0 && !composerOpen;
    const showDivider = dials.showDoneDivider && settled.length > 0;

    const composer =
      composerOpen ? (
        <NewTaskRow
          key="__composer"
          dials={dials}
          labels={labels}
          reduced={reduced}
          onAdd={addTask}
          onClose={() => setComposerOpen(false)}
        />
      ) : null;

    return (
      <motion.div
        data-delete-visibility={dials.deleteVisibility}
        className={cn(
          TOKENS,
          "relative isolate cursor-pointer",
          "tl-card font-sans",
          props.className,
        )}
        style={{
          width: dials.cardWidth,
          maxWidth: "100%",
          height,
          color: "var(--tl-text)",
          fontFamily: "var(--font-inter), ui-sans-serif, system-ui, sans-serif",
        }}
      >
        <div ref={contentRef} style={{ padding: dials.padding }}>
          <div className="flex h-7 items-center justify-between gap-3 px-[10px]">
            <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em]">
              {props.title ?? "This week"}
            </h2>
            <Button
              ref={addButtonRef}
              aria-label={labels.addTask}
              aria-expanded={composerOpen}
              data-add-task=""
              data-ruido="open"
              onClick={() => setComposerOpen(true)}
              className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-full transition-colors duration-150 hover:bg-[var(--tl-chip-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--tl-accent)]"
              render={<motion.button whileTap={{ scale: 0.92 }} style={{
                background: "var(--tl-chip-bg)",
                color: "var(--tl-muted)",
              }} />}
            >
              <svg
                viewBox="0 0 14 14"
                width={13}
                height={13}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.6}
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M7 2.2v9.6M2.2 7h9.6" />
              </svg>
            </Button>
          </div>

          {dials.progressPosition === "top" ? (
            <div className="mt-3 px-[10px]">{progress}</div>
          ) : null}

          <motion.div className="-mx-[10px] mt-2 px-[10px]">
            <LayoutGroup>
              <motion.ul role="list" className="relative">
                <AnimatePresence mode="popLayout" initial={false}>
                  {dials.addPosition === "top" ? composer : null}

                  {open.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      dials={dials}
                      labels={labels}
                      reduced={reduced}
                      onToggle={handleToggle}
                      onDelete={handleDelete}
                      onSequenceEnd={handleSequenceEnd}
                      onMoveFocus={moveFocus}
                      registerInput={registerInput}
                    />
                  ))}

                  {showDivider ? (
                    <motion.li
                      key="__done-divider"
                      layout="position"
                      role="presentation"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="select-none px-[10px] pb-1 pt-3 text-[10.5px] font-medium uppercase tracking-[0.08em]"
                      style={{
                        color: "var(--tl-muted)",
                        paddingLeft: ROW_PADDING + dials.checkboxSize + 12,
                      }}
                    >
                      {labels.completedDivider(settledDone)}
                    </motion.li>
                  ) : null}

                  {settled.map((task) => (
                    <TaskRow
                      key={task.id}
                      task={task}
                      dials={dials}
                      labels={labels}
                      reduced={reduced}
                      onToggle={handleToggle}
                      onDelete={handleDelete}
                      onSequenceEnd={handleSequenceEnd}
                      onMoveFocus={moveFocus}
                      registerInput={registerInput}
                    />
                  ))}

                  {showEmpty ? (
                    <motion.li
                      key="__empty"
                      role="presentation"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.18, ease: "easeOut" }}
                      className="flex items-center px-[10px] text-[13px]"
                      style={{
                        color: "var(--tl-muted)",
                        height: dials.rowHeight,
                      }}
                    >
                      {labels.empty}
                    </motion.li>
                  ) : null}

                  {dials.addPosition === "bottom" ? composer : null}
                </AnimatePresence>
              </motion.ul>
            </LayoutGroup>
          </motion.div>

          {dials.progressPosition === "bottom" ? (
            <div className="mt-3 px-[10px]">{progress}</div>
          ) : null}

        </div>

        <span role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {liveMessage}
        </span>
      </motion.div>
    );
  },
);

export type { TaskListHandle };
