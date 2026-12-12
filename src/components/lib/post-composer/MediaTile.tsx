"use client";

import * as React from "react";
import { animate, motion, useMotionValue } from "motion/react";
import { X } from "lucide-react";
import type { ComposerImage } from "./useFilePipeline";
import type { TileRect } from "./mediaLayout";
import { springOptions, type SpringDials } from "./config";
import { Button } from "@ui-sdk/react/button";

export type MediaTileProps = {
  image: ComposerImage;
  rect: TileRect;
  index: number;
  enterDelay: number;
  tileSpring: SpringDials;
  exitMs: number;
  radius: number;
  ready: boolean;
  disabled: boolean;
  removeLabel: string;
  reducedMotion: boolean;
  onRemove: (id: string, index: number) => void;
};

/** DESIGN.md: the image sits one --lib-inset inside its own pan. */
const TILE_INSET = 4;

export function MediaTile({
  image,
  rect,
  index,
  enterDelay,
  tileSpring,
  exitMs,
  radius,
  ready,
  disabled,
  removeLabel,
  reducedMotion,
  onRemove,
}: MediaTileProps) {
  const x = useMotionValue(rect.x);
  const y = useMotionValue(rect.y);
  const w = useMotionValue(rect.w);
  const h = useMotionValue(rect.h);

  React.useEffect(() => {
    const transition = springOptions(tileSpring, reducedMotion);
    const controls = [
      animate(x, rect.x, transition),
      animate(y, rect.y, transition),
      animate(w, rect.w, transition),
      animate(h, rect.h, transition),
    ];
    return () => controls.forEach((control) => control.stop());
  }, [rect.x, rect.y, rect.w, rect.h, tileSpring, reducedMotion, x, y, w, h]);

  return (
    <motion.div
      role="listitem"
      data-media-tile
      data-image-id={image.id}
      data-tile-index={index}
      className="pc-tile absolute left-0 top-0 overflow-hidden bg-[var(--pc-tile)]"
      style={{
        x,
        y,
        width: w,
        height: h,
        borderRadius: radius,
        // The shell is a pan of its own: the photo sits one inset inside it,
        // so tiles read as nested surfaces instead of raw images on the card.
        padding: TILE_INSET,
      }}
      initial={
        reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88 }
      }
      animate={
        reducedMotion
          ? { opacity: 1, transition: { duration: 0.12 } }
          : {
              opacity: 1,
              scale: 1,
              transition: {
                type: "spring",
                ...tileSpring,
                delay: enterDelay,
              },
            }
      }
      exit={
        reducedMotion
          ? { opacity: 0, transition: { duration: 0.12 } }
          : {
              opacity: 0,
              scale: 0.9,
              transition: { duration: exitMs / 1000, ease: [0.16, 1, 0.3, 1] },
            }
      }
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <motion.img
        src={image.url}
        alt={image.name}
        draggable={false}
        className="h-full w-full select-none object-cover"
        style={{ borderRadius: Math.max(0, radius - TILE_INSET) }}
        initial={{ opacity: 0 }}
        animate={{
          opacity: ready ? 1 : 0,
          transition: { duration: reducedMotion ? 0 : 0.2 },
        }}
      />

      {/* Glass on demand: the disc stays clear over the photo and only frosts
          in on hover or focus, so the image is never dimmed at rest. */}
      <Button
        data-pc-remove
        aria-label={removeLabel}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : 0}
        onClick={() => onRemove(image.id, index)}
        onKeyDown={(event) => {
          if (event.key !== "Delete" && event.key !== "Backspace") return;
          event.preventDefault();
          onRemove(image.id, index);
        }}
        className="pc-tile-remove absolute right-2 top-2 flex size-[26px] cursor-pointer items-center justify-center rounded-full bg-transparent text-white"
        style={{ pointerEvents: disabled ? "none" : undefined }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <X size={13} strokeWidth={1.75} />
      </Button>
    </motion.div>
  );
}
