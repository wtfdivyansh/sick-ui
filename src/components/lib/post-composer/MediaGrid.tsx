"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import type { MotionValue } from "motion/react";
import type { ComposerImage } from "./useFilePipeline";
import { MediaTile } from "./MediaTile";
import { tileRects, type Layout3 } from "./mediaLayout";
import type { SpringDials } from "./config";

export type MediaGridProps = {
  images: ComposerImage[];
  pendingIds: ReadonlySet<string>;
  mediaH: MotionValue<number>;
  width: number;
  rectH: number;
  gap: number;
  tileRadius: number;
  layout3: Layout3;
  tileSpring: SpringDials;
  tileEnterDelay: number;
  tileExitMs: number;
  disabled: boolean;
  dragActive: boolean;
  maxImages: number;
  reducedMotion: boolean;
  attachedLabel: string;
  removeLabel: (index: number, name: string) => string;
  dropZoneLabel: (max: number) => string;
  addToPostLabel: (count: number, max: number) => string;
  limitReachedLabel: string;
  attachButtonRef: React.RefObject<HTMLButtonElement | null>;
  onRemove: (id: string, index: number) => void;
};

export function MediaGrid({
  images,
  pendingIds,
  mediaH,
  width,
  rectH,
  gap,
  tileRadius,
  layout3,
  tileSpring,
  tileEnterDelay,
  tileExitMs,
  disabled,
  dragActive,
  maxImages,
  reducedMotion,
  attachedLabel,
  removeLabel,
  dropZoneLabel,
  addToPostLabel,
  limitReachedLabel,
  attachButtonRef,
  onRemove,
}: MediaGridProps) {
  const gridRef = React.useRef<HTMLDivElement | null>(null);
  const rects = tileRects(images.length, width, rectH, gap, layout3);
  const atLimit = images.length >= maxImages;

  const handleRemove = (id: string, index: number) => {
    const nextImage = images[index + 1] ?? images[index - 1] ?? null;
    onRemove(id, index);
    requestAnimationFrame(() => {
      const tiles =
        gridRef.current?.querySelectorAll<HTMLElement>("[data-media-tile]");
      const nextTile = nextImage
        ? [...(tiles ?? [])].find(
            (tile) => tile.dataset.imageId === nextImage.id,
          )
        : null;
      const nextButton =
        nextTile?.querySelector<HTMLButtonElement>("[data-pc-remove]");
      if (nextButton) {
        nextButton.focus();
        return;
      }
      attachButtonRef.current?.focus();
    });
  };

  return (
    <motion.div
      data-pc-media
      data-media-count={images.length}
      className="relative w-full overflow-hidden"
      style={{ height: mediaH }}
    >
      <div
        ref={gridRef}
        role="list"
        aria-label={attachedLabel}
        className="absolute inset-0"
      >
        <AnimatePresence initial={false}>
          {images.map((image, index) => {
            const rect = rects[index];
            if (!rect) return null;
            return (
              <MediaTile
                key={image.id}
                image={image}
                rect={rect}
                index={index}
                enterDelay={
                  reducedMotion ? 0 : (index * tileEnterDelay) / 1000
                }
                tileSpring={tileSpring}
                exitMs={tileExitMs}
                radius={tileRadius}
                ready={!pendingIds.has(image.id)}
                disabled={disabled}
                removeLabel={removeLabel(index + 1, image.name)}
                reducedMotion={reducedMotion}
                onRemove={handleRemove}
              />
            );
          })}
        </AnimatePresence>
      </div>

      {dragActive ? (
        images.length === 0 ? (
          <motion.div
            data-pc-dropzone
            role="presentation"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{ background: "var(--pc-drop)", borderRadius: tileRadius }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.15 } }}
            exit={{ opacity: 0 }}
          >
            <span className="px-4 text-center text-[13px] leading-snug text-[var(--pc-muted)]">
              {dropZoneLabel(maxImages)}
            </span>
          </motion.div>
        ) : (
          <motion.div
            data-pc-drop-overlay
            role="presentation"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
            style={{
              background:
                "color-mix(in srgb, var(--pc-drop) 88%, transparent)",
              borderRadius: tileRadius,
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.15 } }}
            exit={{ opacity: 0 }}
          >
            <span
              className="px-4 text-center text-[13px] font-medium leading-snug"
              style={{
                color: atLimit ? "var(--pc-danger)" : "var(--pc-muted)",
              }}
            >
              {atLimit
                ? limitReachedLabel
                : addToPostLabel(images.length, maxImages)}
            </span>
          </motion.div>
        )
      ) : null}
    </motion.div>
  );
}
