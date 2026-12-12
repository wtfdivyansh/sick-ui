"use client";

import * as React from "react";
import type { DoneSort, Task } from "./types";

/**
 * Display order is derived, never stored:
 * OPEN (`!done` or still celebrating) keep their array order, then settled
 * done tasks ordered by `doneAt` (latest completion at the bottom) or by their
 * original array position. `holding` keeps a row that is being un-checked in
 * its settled slot until its reverse sequence has finished.
 */
export function useTaskOrder(
  tasks: Task[],
  celebrating: Set<string>,
  doneSort: DoneSort,
  holding: Set<string>,
) {
  return React.useMemo(() => {
    const open: Task[] = [];
    const settled: Task[] = [];

    for (const task of tasks) {
      const stayedPut = holding.has(task.id);
      if ((!task.done && !stayedPut) || celebrating.has(task.id)) open.push(task);
      else settled.push(task);
    }

    if (doneSort === "completion") {
      settled.sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0));
    }

    return { open, settled, ordered: [...open, ...settled] };
  }, [tasks, celebrating, doneSort, holding]);
}

type CelebratingOptions = { failsafeMs: number };

/**
 * The set of rows that must stay put until their sequence has finished. Each
 * id gets a failsafe timeout so a row that never reports back (because it was
 * deleted, or never animated) can't wedge the order.
 */
export function useCelebratingTasks({ failsafeMs }: CelebratingOptions) {
  const [celebrating, setCelebrating] = React.useState<Set<string>>(
    () => new Set(),
  );
  const timers = React.useRef(new Map<string, number>());
  const failsafeRef = React.useRef(failsafeMs);
  failsafeRef.current = failsafeMs;

  const clearTimer = React.useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const mark = React.useCallback(
    (id: string) => {
      setCelebrating((current) => {
        if (current.has(id)) return current;
        const next = new Set(current);
        next.add(id);
        return next;
      });
      clearTimer(id);
      timers.current.set(
        id,
        window.setTimeout(() => {
          timers.current.delete(id);
          setCelebrating((current) => {
            if (!current.has(id)) return current;
            const next = new Set(current);
            next.delete(id);
            return next;
          });
        }, failsafeRef.current),
      );
    },
    [clearTimer],
  );

  const release = React.useCallback(
    (id: string) => {
      clearTimer(id);
      setCelebrating((current) => {
        if (!current.has(id)) return current;
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    },
    [clearTimer],
  );

  React.useEffect(
    () => () => {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    },
    [],
  );

  return { celebrating, mark, release };
}
