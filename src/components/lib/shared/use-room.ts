import { useLayoutEffect, useState, type RefObject } from "react";

/** How wide a fixed-width card can be where it sits: `max`, or the width inside its parent when that's less. */
export function useRoom(ref: RefObject<HTMLElement | null>, max: number) {
  const [room, setRoom] = useState(max);
  useLayoutEffect(() => {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    const measure = () => {
      // at full width while measuring, so a parent that hugs the card can open up again
      const was = el.style.width;
      el.style.width = `${max}px`;
      const { paddingLeft, paddingRight } = getComputedStyle(parent);
      const inside = parent.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      el.style.width = was;
      setRoom(Math.floor(Math.min(max, window.innerWidth, inside > 0 ? inside : max)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref, max]);
  return room;
}
