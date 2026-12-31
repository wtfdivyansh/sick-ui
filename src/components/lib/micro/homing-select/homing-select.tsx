"use client";

import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

const FOCUS =
  "outline-2 outline-offset-2 outline-transparent focus-visible:outline-focus-ring [-webkit-tap-highlight-color:transparent]";

const Chevron = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden className={cn("size-4 shrink-0", className)}>
    <path d="m4.5 6.5 3.5 3.5 3.5-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const GAP = 6;

/**
 * The rows drop out from under the button, the furthest going furthest, and close up into a list.
 * Pick one and that row itself flies up and becomes the button.
 */
export function HomingSelect({
  options,
  defaultValue = options[0],
  onValueChange,
  label,
}: {
  options: string[];
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  label: string;
}) {
  const [value, setValue] = React.useState(defaultValue);
  const reduce = useReduceMotion();
  // The button keeps the old name until the row has landed on it.
  const [shown, setShown] = React.useState(defaultValue);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    if (shown === value) return;
    // By now the row covers the button, so the name changes underneath it.
    // Reopened before that, there is no row coming, so it changes at once.
    const timer = window.setTimeout(() => setShown(value), open || reduce ? 0 : 230);
    return () => window.clearTimeout(timer);
  }, [open, shown, value, reduce]);
  const pan = "flex h-9 w-full items-center justify-between rounded-[11px] micro-tray text-[14px] font-medium text-(--lib-ink)";

  return (
    <Select
      value={value}
      open={open}
      onOpenChange={(next) => {
        cue(next ? "open" : "close", { emphasis: "subtle" });
        setOpen(next);
      }}
      onValueChange={(next) => {
        if (next === null) return;
        setValue(next);
        if (!open) setShown(next);
        onValueChange?.(next);
      }}
    >
      <SelectTrigger aria-label={label} className={cn(pan, "w-40 cursor-pointer pr-2.5 pl-3.5 select-none", FOCUS)}>
        <SelectValue>{shown}</SelectValue>
        <Chevron className={cn("text-(--lib-muted) transition-transform duration-200", open && "rotate-180")} />
      </SelectTrigger>
      <SelectContent
        sideOffset={GAP}
        align="start"
        className={cn(
          "group/list z-50 w-40 overflow-visible border-0 bg-transparent p-0 outline-none",
          // Stays until the row is home, then goes in one frame.
          "data-ending-style:opacity-0 data-ending-style:transition-opacity data-ending-style:delay-[300ms] data-ending-style:duration-[10ms] motion-reduce:data-ending-style:delay-0",
          // While it's open nothing shows above the list, so the rows seem to come from under the button.
          "data-[side=bottom]:data-open:[clip-path:inset(-1px_-8px_-40px)] data-[side=top]:data-open:[clip-path:inset(-40px_-8px_-1px)]",
        )}
        style={{ "--rows": options.length } as React.CSSProperties}
      >
        {options.map((option, i) => (
          <SelectItem
            key={option}
            value={option}
            // The list doesn't mark a new choice while it closes, and this one has somewhere to be.
            data-home={option === value ? "" : undefined}
            style={{ "--i": i } as React.CSSProperties}
            className={cn(
              pan,
              "relative cursor-pointer rounded-none p-1 outline-none select-none first:rounded-t-[11px] last:rounded-b-[11px]",
              // How far each row is from the button, whichever side the list is on.
              "[--home:calc((var(--i)+1)*-36px)] group-data-[side=top]/list:[--home:calc((var(--rows)-var(--i))*36px)]",
              "transition-[translate,border-radius] duration-[420ms] ease-[cubic-bezier(0.3,1.35,0.45,1)] motion-reduce:transition-none",
              "group-data-starting-style/list:translate-y-(--home) group-data-starting-style/list:rounded-[11px]",
              // Going: the chosen one flies to the button, over the rest, which fade where they are.
              "group-data-ending-style/list:data-home:z-10 group-data-ending-style/list:data-home:rounded-[11px]",
              "group-data-ending-style/list:data-home:duration-[300ms] group-data-ending-style/list:data-home:ease-[cubic-bezier(0.3,1.25,0.5,1)]",
              "group-data-[side=bottom]/list:group-data-ending-style/list:data-home:translate-y-[calc(var(--home)-6px)]",
              "group-data-[side=top]/list:group-data-ending-style/list:data-home:translate-y-[calc(var(--home)+6px)]",
              "group-data-ending-style/list:not-data-home:scale-95 group-data-ending-style/list:not-data-home:opacity-0 group-data-ending-style/list:not-data-home:transition-[scale,opacity] group-data-ending-style/list:not-data-home:duration-150 group-data-ending-style/list:not-data-home:ease-out",
              // Covers the gap above as the rows spread, so the list never comes apart.
              "before:absolute before:inset-x-0 before:-top-1 before:h-[5px] before:bg-(--micro-1) dark:before:bg-(--lib-tray) first:before:hidden group-data-ending-style/list:before:hidden",
              "group/row",
            )}
          >
            <span className="flex h-7 flex-1 items-center justify-between rounded-[7px] pr-1.5 pl-2.5 transition-colors duration-100 group-data-highlighted/row:bg-[color-mix(in_oklab,var(--lib-ink)_8%,var(--lib-tray))] group-data-highlighted/row:micro-on group-data-ending-style/list:bg-transparent! group-data-ending-style/list:shadow-none! group-data-ending-style/list:duration-200">
              {option}
              <Chevron className="rotate-180 text-(--lib-muted) opacity-0 transition-[rotate,opacity] duration-200 group-data-ending-style/list:rotate-0 group-data-ending-style/list:opacity-100" />
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
