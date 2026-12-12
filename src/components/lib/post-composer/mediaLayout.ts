export type TileRect = { x: number; y: number; w: number; h: number };

export type Layout3 = "left-tall" | "top-wide";

/**
 * Pure tile layout for 1-4 images. `H` is the final grid height (the media
 * target, not the springing height), so tiles never re-flow mid-spring.
 */
export function tileRects(
  count: number,
  W: number,
  H: number,
  gap: number,
  layout3: Layout3 = "left-tall",
): TileRect[] {
  const n = Math.max(0, Math.min(4, Math.floor(count)));
  const g = Math.max(0, gap);
  const halfW = Math.max(0, (W - g) / 2);
  const halfH = Math.max(0, (H - g) / 2);

  if (n <= 0) return [];
  if (n === 1) return [{ x: 0, y: 0, w: W, h: H }];
  if (n === 2) {
    return [
      { x: 0, y: 0, w: halfW, h: H },
      { x: halfW + g, y: 0, w: halfW, h: H },
    ];
  }
  if (n === 3) {
    if (layout3 === "top-wide") {
      return [
        { x: 0, y: 0, w: W, h: halfH },
        { x: 0, y: halfH + g, w: halfW, h: halfH },
        { x: halfW + g, y: halfH + g, w: halfW, h: halfH },
      ];
    }
    return [
      { x: 0, y: 0, w: halfW, h: H },
      { x: halfW + g, y: 0, w: halfW, h: halfH },
      { x: halfW + g, y: halfH + g, w: halfW, h: halfH },
    ];
  }
  return [
    { x: 0, y: 0, w: halfW, h: halfH },
    { x: halfW + g, y: 0, w: halfW, h: halfH },
    { x: 0, y: halfH + g, w: halfW, h: halfH },
    { x: halfW + g, y: halfH + g, w: halfW, h: halfH },
  ];
}
