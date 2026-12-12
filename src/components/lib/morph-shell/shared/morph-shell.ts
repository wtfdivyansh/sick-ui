"use client";

import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import { animate, useMotionValue, type Transition } from "motion/react";

/**
 * Sizes a shell to whatever it holds, the way WalletConnect does: the shell
 * animates its real width and height (never a scale), so text and corners never
 * stretch while it changes shape. Put `content` on a `w-max` box inside the shell
 * and pass `width` and `height` to the shell's style.
 *
 * A ResizeObserver reports after layout and before paint, so the shell starts
 * moving in the very frame its contents change. Only the resize that follows a
 * change of `shape` (open to closed, say) springs. Any other resize, such as a
 * section inside animating its own height, is followed exactly, so the shell
 * never chases its contents a frame behind. If a shape spring is still under way,
 * it is retargeted instead, unless it is all but done. The first size, and every
 * size under reduced motion, is taken at once. `spec` is read at each resize, so
 * it can depend on state.
 *
 * Views leaving through AnimatePresence's popLayout stay pinned where they were;
 * once the content box changes width they would sit off-centre, so they are
 * re-centred on the same axis as the shell grows.
 */
export function useMorphShell(spec: () => Transition, reduce: boolean, shape: unknown) {
  const width = useMotionValue<number | string>("auto");
  const height = useMotionValue<number | string>("auto");
  const shell = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const specRef = useRef(spec);
  specRef.current = spec;
  const reduceRef = useRef(reduce);
  reduceRef.current = reduce;
  // Marked during render, so the resize the new shape causes is already seen as part of the change.
  const shapeRef = useRef(shape);
  const pending = useRef(0); // until when the shape's own resize may still arrive
  if (shapeRef.current !== shape) {
    shapeRef.current = shape;
    pending.current = performance.now() + 700;
  }

  useLayoutEffect(() => {
    const box = content.current;
    const outer = shell.current;
    if (!box || !outer) return;
    const recentre = () => {
      for (const child of box.children) {
        if (!(child instanceof HTMLElement)) continue;
        if (child.hasAttribute("data-motion-pop-id")) {
          child.style.marginLeft = `${(box.offsetWidth - child.offsetWidth) / 2}px`;
        } else if (child.style.marginLeft) {
          child.style.marginLeft = "";
        }
      }
    };
    const mo = new MutationObserver(recentre);
    mo.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-motion-pop-id"] });
    let first = true;
    let running = 0; // id of the spring under way, 0 for none
    let nextId = 1;
    let target = { w: 0, h: 0 };
    const anims: { stop: () => void }[] = [];
    const ro = new ResizeObserver(([entry]) => {
      const size = entry.borderBoxSize?.[0];
      const w = size ? size.inlineSize : box.offsetWidth;
      const h = size ? size.blockSize : box.offsetHeight;
      recentre();
      anims.splice(0).forEach((a) => a.stop());
      const shapeResize = performance.now() < pending.current;
      pending.current = 0;
      const nearlyThere =
        running && Math.abs(Number(width.get()) - target.w) < 16 && Math.abs(Number(height.get()) - target.h) < 16;
      if (first || reduceRef.current || (!shapeResize && (!running || nearlyThere))) {
        first = false;
        running = 0;
        width.jump(w);
        height.jump(h);
        // Motion values render on the next frame; this has to land in the current one.
        outer.style.width = `${w}px`;
        outer.style.height = `${h}px`;
        return;
      }
      const t = specRef.current();
      const id = (running = nextId++);
      target = { w, h };
      const aw = animate(width, w, t);
      const ah = animate(height, h, t);
      anims.push(aw, ah);
      Promise.all([aw, ah]).then(() => {
        if (running === id) running = 0;
      });
    });
    ro.observe(box, { box: "border-box" });
    return () => {
      ro.disconnect();
      mo.disconnect();
      anims.forEach((a) => a.stop());
    };
  }, [width, height]);

  return { shell, content, width, height };
}

/** Escape or a press outside `root` calls `close` while `open`. */
export function useDismiss(open: boolean, root: RefObject<HTMLElement | null>, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeRef.current();
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && closeRef.current();
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, root]);
}
