"use client";

import * as React from "react";
import { motion } from "framer-motion";
import type { TaskListDials, TaskListLabels } from "./types";
import { Input } from "@ui-sdk/react/input";

type NewTaskRowProps = {
  ref?: React.Ref<HTMLLIElement>;
  dials: TaskListDials;
  labels: TaskListLabels;
  reduced: boolean;
  onAdd: (title: string) => void;
  onClose: () => void;
};

/** The composer row: same anatomy as a task, with a dashed ring for a box. */
export function NewTaskRow({
  ref,
  dials,
  labels,
  reduced,
  onAdd,
  onClose,
}: NewTaskRowProps) {
  const [value, setValue] = React.useState("");
  const [focused, setFocused] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  // Opening the composer puts the caret in it: the plus already said what this
  // row is for, so a second click to start typing is just ceremony.
  React.useEffect(() => {
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      const trimmed = value.trim();
      if (!trimmed) return;
      onAdd(trimmed);
      setValue("");
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  // Fades out in place, matching the task rows: nothing slides sideways.
  return (
    <motion.li
      ref={ref}
      data-composer=""
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{
        duration: reduced ? 0.12 : 0.18,
        ease: "easeOut",
      }}
      className="relative"
    >
      <div
        className="flex items-center gap-[12px] px-[10px]"
        style={{ height: dials.rowHeight }}
      >
        <span
          aria-hidden="true"
          className="shrink-0 rounded-[5px] border border-dashed"
          style={{
            width: dials.checkboxSize,
            height: dials.checkboxSize,
            borderColor: "var(--tl-ring)",
          }}
        />
        <div className="relative min-w-0 flex-1">
          <Input
            ref={inputRef}
            type="text"
            value={value}
            maxLength={120}
            aria-label={labels.newTaskTitle}
            placeholder={focused ? labels.newTaskPlaceholder : ""}
            onChange={(event) => setValue(event.target.value)}
            onFocus={() => setFocused(true)}
            onKeyDown={handleKeyDown}
            onBlur={() => {
              setFocused(false);
              if (!value.trim()) onClose();
            }}
            className="tl-input w-full min-w-0 border-0 bg-transparent p-0 outline-none"
            style={{ fontSize: dials.titleSize, color: "var(--tl-text)" }}
          />
          {!focused && !value ? (
            <span
              aria-hidden="true"
              className="tl-caret pointer-events-none absolute left-0 top-1/2 block w-[1.5px] -translate-y-1/2"
              style={{ height: "1.1em", background: "var(--tl-text)" }}
            />
          ) : null}
        </div>
      </div>
    </motion.li>
  );
}
