"use client";

import { play as cue } from "cuelume";
import { silkImages } from "../../lib/silk-images";
import {
  AnimatePresence,
  LayoutGroup,
  MotionConfig,
  Transition,
  motion,
  useAnimation,
  useMotionValue,
} from "motion/react";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@ui-sdk/react/button";

const IMGS = Object.values(silkImages);

const BASE_ITEM_SIZE = 120;
const GAP = 40;

/** Geometry and motion values, dialled from the demo stage. */
export type RadialConfig = {
  /** How many of the demo images are rendered around the ring. */
  count: number;
  itemSize: number;
  gap: number;
  spring: { stiffness: number; damping: number; mass: number };
  momentumDecay: number;
};

export const RADIAL_DEFAULT_CONFIG: RadialConfig = {
  count: IMGS.length,
  itemSize: BASE_ITEM_SIZE,
  gap: GAP,
  spring: { stiffness: 170, damping: 24, mass: 1.2 },
  momentumDecay: 0.95,
};

const getDynamicRadius = (count: number, itemSize: number, gap: number) => {
  const circumference = count * (itemSize + gap);
  return circumference / (2 * Math.PI);
};

/** Side of the square the ring needs, in CSS pixels. */
export const radialNaturalSize = (config: RadialConfig) =>
  Math.round(
    2 *
      getDynamicRadius(
        Math.min(IMGS.length, Math.max(1, Math.round(config.count))),
        config.itemSize,
        config.gap,
      ) +
      config.itemSize +
      32,
  );

const pointOnCircle = (i: number, n: number, r: number, cx = 0, cy = 0) => {
  const theta = (2 * Math.PI * i) / n - Math.PI / 2;
  const x = cx + r * Math.cos(theta);
  const y = cy + r * Math.sin(theta);
  return { x, y };
};

export const RadialCorousel = ({
  config = RADIAL_DEFAULT_CONFIG,
}: {
  config?: RadialConfig;
}) => {
  const count = Math.min(IMGS.length, Math.max(1, Math.round(config.count)));
  const images = IMGS.slice(0, count);
  const angleIncrement = 360 / count;
  const radius = getDynamicRadius(count, config.itemSize, config.gap);

  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  // A smaller ring while an image is open must not point past the last slide.
  const activeIndex =
    selectedIndex !== null && selectedIndex < count ? selectedIndex : null;
  const rotation = useMotionValue(0);


  const containerRef = useRef<HTMLDivElement | null>(null);
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const isDragging = useRef(false);
  const activePointer = useRef<number | null>(null);
  const lastAngle = useRef(0);
  const velocity = useRef(0);
  const momentum = useRef<number | null>(null);
  const dragStart = useRef({ x: 0, y: 0 });
  const didDrag = useRef(false);

  const SPRING_TRANSITION: Transition = {
    type: "spring",
    stiffness: config.spring.stiffness,
    damping: config.spring.damping,
    mass: config.spring.mass,
  };

  const getAngle = (x: number, y: number) => {
    if (!containerRef.current) return 0;
    const rect = containerRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    return Math.atan2(dy, dx) * (180 / Math.PI);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // The focused image owns the pointer; the ring behind it must not turn.
    if (activeIndex !== null) return;
    /* Touch and pen spin only from the wheel itself, so a swipe anywhere else
       on the page keeps scrolling normally. A mouse can grab the whole stage,
       exactly as it always could. */
    if (
      e.pointerType !== "mouse" &&
      !wheelRef.current?.contains(e.target as Node)
    ) {
      return;
    }
    // One finger at a time: a second touch must not jump the wheel.
    if (activePointer.current !== null) return;
    activePointer.current = e.pointerId;
    isDragging.current = true;
    // A press that never moves must not inherit the spin of the last drag.
    velocity.current = 0;
    didDrag.current = false;
    dragStart.current = { x: e.clientX, y: e.clientY };
    lastAngle.current = getAngle(e.clientX, e.clientY);
    if (momentum.current) cancelAnimationFrame(momentum.current);
    /* Touch and pen keep spinning past the wheel's edge; the mouse keeps its
       old behaviour (leaving the stage ends the drag) and, without capture,
       a click still lands on the tile under the cursor. */
    if (e.pointerType !== "mouse") {
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointer.current !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    activePointer.current = null;
    isDragging.current = false;
    // A spin let go with speed sounds like the wheel being flung on.
    if (didDrag.current) cue("navigate", { emphasis: "subtle" });
    simulateMomentum();
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointer.current !== e.pointerId) return;
    activePointer.current = null;
    isDragging.current = false;
    velocity.current = 0;
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    handlePointerUp(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeIndex !== null) return;
    if (!isDragging.current || activePointer.current !== e.pointerId) return;

    // Fingers wander more than a mouse, so touch gets a little more slack.
    const slop = e.pointerType === "touch" ? 10 : 4;
    if (
      !didDrag.current &&
      Math.hypot(
        e.clientX - dragStart.current.x,
        e.clientY - dragStart.current.y,
      ) > slop
    ) {
      didDrag.current = true;
    }

    const currentAngle = getAngle(e.clientX, e.clientY);
    let delta = currentAngle - lastAngle.current;

    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    let next = rotation.get() + delta;
    next = ((next % 360) + 360) % 360;

    rotation.set(next);

    velocity.current = delta;
    lastAngle.current = currentAngle;
  };

  const simulateMomentum = () => {
    const decay = config.momentumDecay;
    const step = () => {
      velocity.current *= decay;
      if (Math.abs(velocity.current) < 0.05) {
        velocity.current = 0;
        momentum.current = null;
        return;
      }
      rotation.set(rotation.get() + velocity.current);
      momentum.current = requestAnimationFrame(step);
    };
    momentum.current = requestAnimationFrame(step);
  };

  const handleClick = async () => {};

  function getShortestRotationToZero(
    rotation: number,
    selectedIndex: number
  ): number {
    const currentItemAngle = angleIncrement * selectedIndex;

    let target = -rotation;

    target = ((((target + 180) % 360) + 360) % 360) - 180;

    const option1 = target;
    const option2 = target + 360;

    const dist1 = Math.abs(option1 - currentItemAngle);
    const dist2 = Math.abs(option2 - currentItemAngle);

    const nearest = dist1 < dist2 ? option1 : option2;
    console.log(dist1, dist2, nearest);

    return nearest;
  }

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-ground flex items-center justify-center select-none font-sans"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onPointerLeave={handlePointerLeave}
    >
      <MotionConfig transition={SPRING_TRANSITION}>
        <motion.div className="flex w-full h-full items-center justify-center">
          <LayoutGroup>
            <AnimatePresence mode="wait" initial={false}>
              {activeIndex !== null && (
                <motion.div
                  className="fixed backdrop-blur-xl bg-[color-mix(in_srgb,var(--ground)_72%,transparent)] inset-0 z-20 "
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                ></motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="popLayout" initial={false}>
              {activeIndex !== null && (
                <motion.div
                  className="fixed  inset-0 z-30 flex items-center justify-center"
                  key={`item-${activeIndex}`}
                  style={{
                    rotate: rotation,
                    transformOrigin: "center center",
                  }}
                  initial={{ filter: "blur(4px)" }}
                  animate={{ filter: "blur(0px)" }}
                  exit={{ filter: "blur(4px)" }}
                  transition={{
                    ...SPRING_TRANSITION,
                  }}
                >
                  <div className="relative flex items-center justify-center z-50">
                    <motion.div
                      className="absolute flex items-center justify-center rounded-[var(--lib-radius)] bg-[var(--lib-tray)] p-[var(--lib-inset)] size-80"
                      layoutId={`item-${activeIndex}`}
                      initial={{ rotate: angleIncrement * activeIndex }}
                      animate={{
                        rotate: getShortestRotationToZero(
                          rotation.get(),
                          activeIndex,
                        ),
                      }}
                    >
                      <motion.img
                        src={images[activeIndex].src}
                        alt={images[activeIndex].alt}
                        draggable={false}
                        className="h-full w-full object-cover rounded-[var(--lib-radius-inner)]"
                      />
                      <Button
                        aria-label="Close image"
                        data-cuelume-close="" onClick={() => setSelectedIndex(null)}
                        className="absolute top-2 right-2 grid size-9 cursor-pointer place-items-center rounded-full bg-[var(--lib-field)] text-[var(--lib-muted)] transition-colors duration-150 hover:text-[var(--lib-ink)] focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]"
                      >
                        <X className="size-4" aria-hidden="true" />
                      </Button>
                    </motion.div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div
              ref={wheelRef}
              className="flex items-center justify-center relative cursor-grab touch-none active:cursor-grabbing "
              style={{ width: radius * 2, height: radius * 2 }}
            >
              <motion.div
                style={{ rotate: rotation }}
                className="absolute inset-0 flex items-center justify-center origin-center  rounded-full"
              >
                {images.map((image, i) => {
                  const { x, y } = pointOnCircle(i, count, radius);
                  const angle = angleIncrement * i;

                  return (
                    <motion.div
                      key={`item-${i}`}
                      className="absolute origin-center"
                      style={{
                        height: config.itemSize,
                        width: config.itemSize,
                        transform: `translateX(${x}px) translateY(${y}px)`,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        // A spin ends with a click on whatever sits under the
                        // pointer; only a real tap opens the image.
                        if (didDrag.current) return;
                        // Freeze the wheel so the opened photo cannot turn.
                        if (momentum.current) {
                          cancelAnimationFrame(momentum.current);
                          momentum.current = null;
                        }
                        velocity.current = 0;
                        cue("open");
                        setSelectedIndex(i);
                        handleClick();
                      }}
                    >
                      <motion.div
                        layoutId={`item-${i}`}
                        className="flex items-center justify-center rounded-xl bg-[var(--lib-tray)] p-1 cursor-pointer size-full"
                        style={{ rotate: angle }}
                      >
                        <img
                          src={image.src}
                          alt={image.alt}
                          draggable={false}
                          className="h-full w-full object-cover rounded-lg"
                        />
                      </motion.div>
                    </motion.div>
                  );
                })}
              </motion.div>
            </div>
          </LayoutGroup>
        </motion.div>
      </MotionConfig>
    </div>
  );
};
