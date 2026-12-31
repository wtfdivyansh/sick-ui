"use client";

import { AnimatePresence, animate, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { ArrowDownToLine, Ban, Check, X } from "lucide-react";
import { play as cue } from "@anaarsonist/ruido";
import * as React from "react";
import { membrane } from "../../shared/membrane";
import { useReduceMotion } from "../../shared/use-reduce-motion";
import { cn } from "../../../../lib/utils";

export type MagnetDropzoneHandle = {
  /** For things you drag about yourself: where one is now, in the window, and whether it would be taken. */
  near: (x: number, y: number, welcome?: boolean) => void;
  leave: () => void;
  /** Let go there. Answers whether it was taken. */
  drop: (files: File[], x: number, y: number) => boolean;
};

export type MagnetDropzoneProps = {
  files: File[];
  onFilesChange: (files: File[]) => void;
  label?: string;
  hint?: string;
  /** As on a file input: "image/*,.pdf". */
  accept?: string;
  multiple?: boolean;
  /** How far off it notices a file, in px. */
  range?: number;
  /** How far its edge reaches out to one, in px. */
  reach?: number;
  ref?: React.Ref<MagnetDropzoneHandle>;
  className?: string;
};

const CORNER = 24;
/** From the edge to the dotted line. */
const INSET = 9;
const SIZES = ["B", "KB", "MB", "GB"];

function weigh(bytes: number) {
  const n = bytes ? Math.min(SIZES.length - 1, Math.floor(Math.log(bytes) / Math.log(1000))) : 0;
  const size = bytes / 1000 ** n;
  return `${size >= 10 || !n ? Math.round(size) : size.toFixed(1)} ${SIZES[n]}`;
}

/** One picture address per file, kept for as long as the file is. */
const pictures = new WeakMap<File, string>();
function pictureOf(file: File) {
  if (!file.type.startsWith("image/")) return;
  if (!pictures.has(file)) pictures.set(file, URL.createObjectURL(file));
  return pictures.get(file);
}

const TINTS: Record<string, string> = { pdf: "#e5484d", zip: "#d98a00", doc: "#3e7bfa", docx: "#3e7bfa", csv: "#2f9e62", xlsx: "#2f9e62" };

/** A file as a little sheet of paper: its picture if it is one, or what kind it is. */
export function FileFace({ file, className }: { file: File; className?: string }) {
  const picture = pictureOf(file);
  const kind = (file.name.split(".").pop() ?? "").toLowerCase().slice(0, 4);
  return (
    <span aria-hidden className={cn("relative block aspect-[4/5] w-9 shrink-0 select-none", className)}>
      <svg viewBox="0 0 40 50" className="absolute inset-0 size-full">
        <path d="M6 0H27L40 13V44Q40 50 34 50H6Q0 50 0 44V6Q0 0 6 0Z" fill="#fff" className="stroke-black/15 stroke-[0.75px] dark:stroke-none" />
        {!picture && <path d="M8 18H32M8 24H32" stroke="#d9d9de" strokeWidth="2.5" strokeLinecap="round" />}
        {!picture && (
          <>
            <rect x="5" y="31" width="30" height="13" rx="3.5" fill={TINTS[kind] ?? "#8b8b94"} />
            <text x="20" y="40.6" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#fff" letterSpacing=".02em">
              {kind.toUpperCase()}
            </text>
          </>
        )}
      </svg>
      {picture && (
        // eslint-disable-next-line @next/next/no-img-element -- a file that is only in this page
        <img
          src={picture}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full rounded-[12%] object-cover [clip-path:polygon(0_0,67.5%_0,100%_26%,100%_100%,0_100%)]"
        />
      )}
      <svg viewBox="0 0 40 50" className="absolute inset-0 size-full">
        <path d="M27 0L40 13H31Q27 13 27 9Z" fill="#c9c9d1" />
      </svg>
    </span>
  );
}

function welcomes(accept: string | undefined, type: string, name?: string) {
  if (!accept) return true;
  return accept.split(",").some((rule) => {
    const want = rule.trim().toLowerCase();
    // Until it is let go only its type is known, so a rule about names can't turn it away yet.
    if (want.startsWith(".")) return name === undefined ? !type || type.endsWith(want.slice(1)) : name.toLowerCase().endsWith(want);
    return want.endsWith("/*") ? type.startsWith(want.slice(0, -1)) : type === want;
  });
}

/**
 * A place to drop files that reaches for them. Bring one close and the nearest edge stretches out to
 * meet it; let go and it is swallowed, and you can see it go down. One it doesn't take makes it shrink
 * back instead. Press it and it is an ordinary file picker.
 */
export function MagnetDropzone({
  files,
  onFilesChange,
  label = "Drop files here",
  hint,
  accept,
  multiple = true,
  range = 130,
  reach = 34,
  ref,
  className,
}: MagnetDropzoneProps) {
  const reduce = useReduceMotion();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const innerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  /** Nothing about, one coming, one over it, or one it won't have. */
  const [mood, setMood] = React.useState<"idle" | "near" | "over" | "no">("idle");
  const [note, setNote] = React.useState("");
  const [meal, setMeal] = React.useState<{ id: number; x: number; y: number; to: number; file: File } | null>(null);

  const wide = useMotionValue(0);
  const tall = useMotionValue(0);
  // The point on the edge that reaches, and by how much.
  const soft = { stiffness: 220, damping: 19 };
  const atX = useSpring(0, { stiffness: 420, damping: 36 });
  const atY = useSpring(0, { stiffness: 420, damping: 36 });
  const pull = useSpring(0, soft);
  const swell = useSpring(0, { stiffness: 200, damping: 12 });
  // A lump on its way down, 0 to 1, and how big it is.
  const gulp = useMotionValue(0);
  const lump = useMotionValue(0);

  const shape = useTransform(() => {
    const w = wide.get();
    const h = tall.get();
    const ax = atX.get();
    const ay = atY.get();
    const p = pull.get();
    const s = swell.get();
    const g = -20 + gulp.get() * (h + 40);
    const l = lump.get();
    return membrane(w, h, CORNER, (x, y, nx) => {
      const near = ((x - ax) ** 2 + (y - ay) ** 2) / (2 * 40 ** 2);
      return s + p * Math.exp(-near) + l * Math.abs(nx) * Math.exp(-((y - g) ** 2) / (2 * 22 ** 2));
    });
  });
  // The same edge again, a little way in: the dotted line everyone knows to drop things on.
  const inner = useTransform(() => {
    const w = wide.get();
    const h = tall.get();
    const ax = atX.get();
    const ay = atY.get();
    const p = pull.get();
    const s = swell.get();
    const g = -20 + gulp.get() * (h + 40);
    const l = lump.get();
    return membrane(w - INSET * 2, h - INSET * 2, CORNER - INSET * 0.6, (x, y, nx) => {
      const near = ((x + INSET - ax) ** 2 + (y + INSET - ay) ** 2) / (2 * 40 ** 2);
      return s + p * 0.94 * Math.exp(-near) + l * Math.abs(nx) * Math.exp(-((y + INSET - g) ** 2) / (2 * 22 ** 2));
    });
  });
  const march = useMotionValue(0);
  const busy = mood === "near" || mood === "over";
  React.useEffect(() => {
    if (!busy || reduce) return;
    const walk = animate(march, march.get() - 12, { duration: mood === "over" ? 0.4 : 0.8, ease: "linear", repeat: Infinity });
    return () => walk.stop();
  }, [busy, mood, reduce, march]);

  // The words lean towards whatever is coming, too.
  const leanX = useTransform(() => (wide.get() ? (atX.get() / wide.get() - 0.5) * pull.get() * 0.4 : 0));
  const leanY = useTransform(() => (tall.get() ? (atY.get() / tall.get() - 0.5) * pull.get() * 0.4 : 0));

  const measured = React.useRef(false);
  React.useLayoutEffect(() => {
    const read = () => {
      wide.set(rootRef.current!.offsetWidth);
      const to = innerRef.current!.offsetHeight;
      if (measured.current && !reduce) animate(tall, to, { type: "spring", visualDuration: 0.36, bounce: 0.22 });
      else tall.jump(to);
      measured.current = true;
    };
    read();
    const watch = new ResizeObserver(read);
    watch.observe(innerRef.current!);
    watch.observe(rootRef.current!);
    return () => watch.disconnect();
  }, [reduce, wide, tall]);

  const reaching = React.useRef(false);
  const was = React.useRef("idle");
  const leave = React.useCallback(() => {
    reaching.current = false;
    was.current = "idle";
    setMood("idle");
    pull.set(0);
    swell.set(0);
  }, [pull, swell]);

  const near = React.useCallback(
    (cx: number, cy: number, welcome = true) => {
      const box = rootRef.current!.getBoundingClientRect();
      const x = cx - box.left;
      const y = cy - box.top;
      const ex = Math.max(0, Math.min(box.width, x));
      const ey = Math.max(0, Math.min(box.height, y));
      const far = Math.hypot(x - ex, y - ey);
      if (far > range) return leave();
      const inside = !far;
      const next = !welcome ? "no" : inside ? "over" : "near";
      if (next !== was.current) {
        // A tick as it notices, and a fuller one once letting go will do it.
        if (next === "over") cue("toggle", { emphasis: "subtle" });
        else if (was.current === "idle") cue("tap", { emphasis: "subtle" });
        setNote("");
      }
      was.current = next;
      setMood(next);
      if (reduce) return;
      if (!reaching.current) {
        // Nothing was reaching yet, so it starts from the right place, not from the last one.
        atX.jump(ex);
        atY.jump(ey);
      }
      reaching.current = true;
      if (!inside) {
        atX.set(ex);
        atY.set(ey);
      }
      const close = 1 - far / range;
      // It goes all the way to a file that is close enough to touch, and no further.
      pull.set(inside ? 0 : welcome ? Math.min(far * 0.9, reach * (0.25 + close)) : -reach * 0.5 * close);
      swell.set(inside ? (welcome ? 4 : -5) : 0);
    },
    [range, reach, reduce, atX, atY, pull, swell, leave],
  );

  const shake = useMotionValue(0);
  const meals = React.useRef(0);
  const take = (all: File[], at?: { x: number; y: number }) => {
    const good = all.filter((file) => welcomes(accept, file.type, file.name)).slice(0, multiple ? undefined : 1);
    leave();
    if (!good.length) {
      if (all.length) {
        setNote(`Can't take ${all[0].name}`);
        cue("error", { emphasis: "subtle" });
        if (!reduce) animate(shake, 0, { type: "spring", stiffness: 520, damping: 9, velocity: 320 });
      }
      return false;
    }
    setNote("");
    cue("success");
    if (at && !reduce) {
      const box = rootRef.current!.getBoundingClientRect();
      setMeal({ id: ++meals.current, x: at.x - box.left, y: at.y - box.top, to: box.width / 2, file: good[0] });
      gulp.jump(0);
      animate(gulp, 1, { duration: 0.62, ease: [0.4, 0, 0.5, 1], delay: 0.1 });
      animate(lump, [lump.get(), 13, 11, 0], { duration: 0.72, times: [0, 0.3, 0.75, 1], ease: "easeInOut", delay: 0.06 });
    }
    onFilesChange(multiple ? [...files, ...good] : good);
    return true;
  };

  React.useImperativeHandle(ref, () => ({
    near,
    leave,
    drop: (all, x, y) => {
      const box = rootRef.current!.getBoundingClientRect();
      const edge = 24;
      if (x < box.left - edge || x > box.right + edge || y < box.top - edge || y > box.bottom + edge) {
        leave();
        return false;
      }
      return take(all, { x, y });
    },
  }));

  // Files from the desktop are followed anywhere over the window, not just over the box.
  React.useEffect(() => {
    const move = (event: DragEvent) => {
      const data = event.dataTransfer;
      if (!data || ![...data.types].includes("Files")) return;
      const items = [...data.items].filter((item) => item.kind === "file");
      near(event.clientX, event.clientY, !items.length || items.some((item) => welcomes(accept, item.type)));
    };
    const out = (event: DragEvent) => {
      if (!event.relatedTarget) leave();
    };
    window.addEventListener("dragover", move);
    window.addEventListener("dragleave", out);
    window.addEventListener("drop", leave);
    return () => {
      window.removeEventListener("dragover", move);
      window.removeEventListener("dragleave", out);
      window.removeEventListener("drop", leave);
    };
  }, [accept, near, leave]);

  return (
    <div
      ref={rootRef}
      className={cn("relative w-full text-(--lib-ink)", className)}
      onDragOver={(event) => {
        if (![...event.dataTransfer.types].includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        take([...event.dataTransfer.files], { x: event.clientX, y: event.clientY });
      }}
    >
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        <motion.path
          d={shape}
          className={cn(
            "transition-[fill] duration-200",
            mood === "over"
              ? "fill-[#ebecef] dark:fill-[color-mix(in_oklab,var(--lib-ink)_15%,var(--ground))]"
              : "micro-shape [--raised:8%]",
          )}
        />
        <motion.path
          d={inner}
          transform={`translate(${INSET} ${INSET})`}
          fill="none"
          strokeWidth={1.75}
          strokeDasharray="5 7"
          strokeLinecap="round"
          className={cn(
            "transition-[stroke,stroke-opacity] duration-200",
            mood === "no" ? "stroke-(--critical-text)" : "stroke-(--lib-ink)",
            busy ? "[stroke-opacity:.7]" : mood === "no" ? "[stroke-opacity:.9]" : "[stroke-opacity:.18]",
          )}
          style={{ strokeDashoffset: march }}
        />
      </svg>
      <AnimatePresence>
        {meal && (
          <motion.span
            key={meal.id}
            aria-hidden
            className="pointer-events-none absolute top-0 left-0 z-10 -mt-7 -ml-6 w-12"
            initial={{ x: meal.x, y: meal.y, scale: 1, opacity: 1 }}
            // Narrower as it goes in, as anything is that is being swallowed.
            animate={{ x: meal.to, y: 48, scaleX: 0.12, scaleY: 0.3, opacity: 0 }}
            transition={{ duration: 0.38, ease: [0.5, 0, 0.75, 0.5], opacity: { duration: 0.1, delay: 0.28 } }}
            onAnimationComplete={() => setMeal(null)}
          >
            <FileFace file={meal.file} className="w-12" />
          </motion.span>
        )}
      </AnimatePresence>
      <div ref={innerRef} className="relative">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className={cn(
            "group/pick flex w-full cursor-pointer flex-col items-center rounded-[24px] px-6 pt-9 text-center outline-2 outline-offset-2 outline-transparent select-none [-webkit-tap-highlight-color:transparent] focus-visible:outline-focus-ring",
            files.length ? "pb-5" : "pb-9",
          )}
        >
          <motion.span className="flex flex-col items-center" style={{ x: leanX, y: leanY }}>
            <motion.span className="flex flex-col items-center" style={{ x: shake }}>
              <span
                aria-hidden
                className={cn(
                  "relative mb-3.5 grid size-11 place-items-center rounded-[14px] transition-[background-color,color,scale] duration-200",
                  mood === "over"
                    ? "scale-110 bg-(--lib-ink) text-(--ground)"
                    : mood === "no"
                      ? "scale-92 bg-[color-mix(in_oklab,var(--critical-text)_16%,transparent)] text-(--critical-text)"
                      : "bg-[color-mix(in_oklab,var(--lib-ink)_9%,transparent)] micro-on text-(--lib-ink) group-hover/pick:bg-[color-mix(in_oklab,var(--lib-ink)_14%,transparent)] group-hover/pick:micro-hover",
                )}
              >
                <AnimatePresence initial={false}>
                  {mood === "no" ? (
                    <motion.span
                      key="no"
                      className="absolute"
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ duration: 0.14 }}
                    >
                      <Ban className="size-5" strokeWidth={2} />
                    </motion.span>
                  ) : (
                    <motion.span
                      key="in"
                      className="absolute"
                      initial={{ opacity: 0, scale: 0.6 }}
                      // Says which way while there is something to bring in.
                      animate={{ opacity: 1, scale: 1, y: busy && !reduce ? [0, 3, 0] : 0 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{
                        duration: 0.14,
                        y: busy && !reduce ? { duration: 0.7, repeat: Infinity, ease: "easeInOut" } : { duration: 0.15 },
                      }}
                    >
                      <ArrowDownToLine className="size-5" strokeWidth={2} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <span className="text-[15px] leading-5 font-medium">
                {mood === "over" ? "Let go to add it" : mood === "near" ? "Bring it here" : mood === "no" ? "Not this one" : label}
              </span>
              <span
                className={cn(
                  "mt-1 text-[13px] leading-[18px] transition-colors duration-150",
                  note || mood === "no" ? "text-(--critical-text)" : "text-(--lib-muted)",
                )}
              >
                {note || hint || "or press to choose"}
              </span>
            </motion.span>
          </motion.span>
        </button>
        <ul className={cn("m-0 list-none px-4", files.length ? "pb-4" : "p-0")}>
          <AnimatePresence initial={false} mode="popLayout">
            {files.map((file) => (
              <motion.li
                key={`${file.name}-${file.size}-${file.lastModified}`}
                layout={reduce ? false : "position"}
                className="flex h-14 items-center gap-3 pl-1"
                initial={reduce ? false : { opacity: 0, y: -16, scale: 0.96 }}
                // Once it has gone down.
                animate={{
                  opacity: 1,
                  y: 0,
                  scale: 1,
                  transition: { type: "spring", visualDuration: 0.36, bounce: 0.3, delay: reduce ? 0 : 0.46 },
                }}
                exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.14 } }}
                transition={{ type: "spring", visualDuration: 0.3, bounce: 0.12 }}
              >
                <span className="relative">
                  <FileFace file={file} className="w-8" />
                  <motion.span
                    aria-hidden
                    className="absolute -right-1.5 -bottom-1 grid size-4 place-items-center rounded-full bg-(--success-text) text-(--ground) ring-2 ring-[color-mix(in_oklab,var(--lib-ink)_8%,var(--ground))]"
                    initial={reduce ? false : { scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: "spring", visualDuration: 0.26, bounce: 0.5, delay: reduce ? 0 : 0.78 }}
                  >
                    <Check className="size-2.5" strokeWidth={4} />
                  </motion.span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] leading-5 font-medium">{file.name}</span>
                  <span className="block text-[12px] leading-4 text-(--lib-muted) tabular-nums">{weigh(file.size)}</span>
                </span>
                <button
                  type="button"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => {
                    cue("close", { emphasis: "subtle" });
                    onFilesChange(files.filter((other) => other !== file));
                  }}
                  className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-[10px] text-(--lib-muted) outline-2 -outline-offset-2 outline-transparent transition-colors duration-150 hover:bg-[color-mix(in_oklab,var(--lib-ink)_8%,transparent)] hover:micro-tint hover:text-(--lib-ink) focus-visible:outline-focus-ring"
                >
                  <X aria-hidden className="size-4" strokeWidth={2.25} />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      </div>
      <input
        ref={inputRef}
        type="file"
        hidden
        tabIndex={-1}
        aria-label={label}
        accept={accept}
        multiple={multiple}
        onChange={(event) => {
          take([...(event.target.files ?? [])]);
          // So the same one can be chosen again.
          event.target.value = "";
        }}
      />
      <span role="status" className="sr-only">
        {note || (files.length ? `${files.length} ${files.length === 1 ? "file" : "files"} added` : "")}
      </span>
    </div>
  );
}
