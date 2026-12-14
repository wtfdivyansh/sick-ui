"use client";

import { play as cue } from "cuelume";
import { useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useSpring,
  type PanInfo,
} from "framer-motion";
import { Slider, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";
import { cn } from "../../lib/utils";
import { SlidingNumber } from "../motion-primitives/sliding-number";

const TOTAL_BARS = 67;
const bars = new Array(TOTAL_BARS).fill(0);

// Everything's measured from the middle: the knob's edge is at 73px, the pointer's tip at 84 and the ticks at 94.
const PLATE =
  "bg-[#f5f4f9] shadow-[inset_0_1px_3px_rgba(60,56,90,0.05)] dark:bg-[#2b2b2f] dark:shadow-[inset_0_2px_6px_rgba(0,0,0,0.35),inset_0_-1px_0_rgba(255,255,255,0.03)]";
const RIM =
  "bg-white shadow-[0_0_0_1px_rgba(40,38,60,0.09),0_1px_2px_rgba(40,38,60,0.04)] dark:bg-[#1b1b1e] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.07),0_12px_32px_-8px_rgba(0,0,0,0.6)]";
// The light's above: a bright top edge, a tight contact shadow, then two softer ones that fall further and further down.
// In the dark a shadow can only show against something lighter, so they're much stronger there and the lit edge does more.
const KNOB =
  "bg-[linear-gradient(150deg,#fff_35%,#f6f6f9)] dark:bg-[linear-gradient(165deg,#525256,#3b3b3f_70%)]";
// the knob's own edge, and the little shade right beside it
const EDGE =
  "shadow-[inset_0_1px_0_#fff,inset_0_-2px_3px_rgba(50,46,80,0.03),0_0_0_0.5px_rgba(50,46,80,0.08),0_1px_3px_rgba(50,46,80,0.12)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_0_0_0.5px_rgba(255,255,255,0.05),inset_0_-2px_4px_rgba(0,0,0,0.22),0_0_0_0.5px_rgba(0,0,0,0.55),0_1px_3px_rgba(0,0,0,0.45)]";
// the shadow it casts, on the plate only: the pointer lies on top of it, so it's never lost in the dark
const RAISED =
  "shadow-[0_8px_16px_rgba(50,46,80,0.1),0_18px_30px_rgba(50,46,80,0.18)] dark:shadow-[0_3px_6px_rgba(0,0,0,0.35),0_10px_16px_rgba(0,0,0,0.42),0_20px_30px_rgba(0,0,0,0.5)]";
const PRESSED =
  "shadow-[0_4px_9px_rgba(50,46,80,0.11),0_10px_18px_rgba(50,46,80,0.14)] dark:shadow-[0_2px_4px_rgba(0,0,0,0.35),0_5px_9px_rgba(0,0,0,0.42),0_11px_18px_rgba(0,0,0,0.42)]";

/** The pointer. It carries on under the knob, which covers all but its tip. */
const Pointer = (props: React.SVGProps<SVGSVGElement>) => (
  <svg width="38" height="20" viewBox="0 0 38 20" fill="none" aria-hidden {...props}>
    <path d="M0 18C6.4 13.4 11.2 7.2 14.5 2.9C16.7-.1 21.3-.1 23.5 2.9C26.8 7.2 31.6 13.4 38 18V20H0Z" fill="currentColor" />
    <circle cx="19" cy="5.6" r="2.3" className="fill-white/40 dark:fill-white/45" />
  </svg>
);

export default function KnobSlider({
  defaultValue = 0,
  label = "Volume",
  className,
}: {
  defaultValue?: number;
  label?: string;
  className?: string;
}) {
  const rotation = useMotionValue((defaultValue / 100) * 360);
  const [value, setValue] = useState(defaultValue);
  const [dragging, setDragging] = useState(false);
  const springRotation = useSpring(rotation, {
    stiffness: 150,
    damping: 20,
    mass: 0.5,
  });
  const knobRef = useRef<HTMLDivElement>(null);

  // A soft click at every tenth, the way a stepped knob clicks into its detents.
  const detent = useRef(Math.round(defaultValue / 10));
  useMotionValueEvent(rotation, "change", (latest) => {
    const next = Math.round((latest / 360) * 100);
    const notch = Math.round(next / 10);
    if (notch !== detent.current) {
      cue("select", { emphasis: "subtle", direction: notch > detent.current ? "forward" : "back" });
      detent.current = notch;
    }
    setValue(next);
  });

  function setFromAngle(angle: number) {
    let rotate = angle + 90;
    if (rotate < 0) rotate += 360;

    const current = rotation.get();
    let delta = rotate - current;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    rotation.set(Math.min(360, Math.max(0, current + delta)));
  }

  const onDrag = (_: unknown, info: PanInfo) => {
    if (!knobRef.current) return;
    const rect = knobRef.current.getBoundingClientRect();
    const angle =
      Math.atan2(
        info.point.y - (rect.top + rect.height / 2),
        info.point.x - (rect.left + rect.width / 2)
      ) *
      (180 / Math.PI);
    setFromAngle(angle);
  };

  return (
    <div
      className={cn("flex h-full min-h-90 w-full items-center justify-center", className)}
    >
      <Slider
        value={value}
        min={0}
        max={100}
        step={1}
        largeStep={10}
        onValueChange={(next) => rotation.set((next / 100) * 360)}
        className={cn("relative flex size-60 items-center justify-center rounded-full p-[9px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-4 has-[:focus-visible]:outline-focus-ring", RIM)}
      >
        {/* ui-sdk owns the control through a 1px thumb; the knob turns from the value. */}
        <SliderTrack className="pointer-events-none absolute inset-0">
          <SliderThumb aria-label={label} className="size-px opacity-0" />
        </SliderTrack>
        {/* the plate clips the knob's shadow, so it never falls past the rim */}
        <div className={cn("relative isolate flex size-full items-center justify-center overflow-hidden rounded-full", PLATE)}>
          <div className={cn("absolute size-[146px] rounded-full transition-[scale,box-shadow] duration-200 ease-out-quint", dragging ? `scale-[0.985] ${PRESSED}` : RAISED)} />

          {/* under the knob, so its edge cuts the pointer off */}
          <motion.div className="pointer-events-none absolute size-[168px]" style={{ rotate: springRotation }}>
            <Pointer className="absolute left-1/2 top-0 -translate-x-1/2 text-[#8e8d97] dark:text-[#b9b9bc]" />
          </motion.div>

          <motion.div
            ref={knobRef}
            drag
            dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
            dragElastic={0}
            dragMomentum={false}
            onDragStart={() => setDragging(true)}
            onDrag={onDrag}
            onDragEnd={() => setDragging(false)}
            className={cn(
              "relative flex size-[146px] touch-none items-center justify-center rounded-full transition-[scale] duration-200 ease-out-quint",
              KNOB,
              EDGE,
              dragging ? "scale-[0.985] cursor-grabbing" : "cursor-grab"
            )}
          >
            <div className="select-none text-[50px] font-bold tabular-nums text-[#85848e] [text-shadow:0_1px_3px_rgba(50,46,80,0.16)] dark:text-[#d6d6d9] dark:[text-shadow:0_2px_4px_rgba(0,0,0,0.45)]">
              <SlidingNumber value={value} />
            </div>
          </motion.div>

          {/* last, so the knob's shadow never dims them */}
          <div className="pointer-events-none absolute flex items-center justify-center">
            {bars.map((_, index) => {
              const angle = (index / TOTAL_BARS) * 360;
              const hasPassed = angle <= rotation.get();
              return (
                <div
                  key={index}
                  style={{ transform: `rotate(${angle.toFixed(3)}deg) translateY(-94px)` }}
                  className={cn(
                    "absolute h-[9px] w-[1.5px] rounded-full transition-colors duration-100 ease-out",
                    hasPassed ? "bg-[#85848e] dark:bg-[#f0f0f2]" : "bg-[#d8d7df] dark:bg-white/[0.17]"
                  )}
                />
              );
            })}
          </div>
        </div>
      </Slider>
    </div>
  );
}
