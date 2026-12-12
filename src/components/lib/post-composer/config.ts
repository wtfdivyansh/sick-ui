export type SpringDials = {
  stiffness: number;
  damping: number;
  mass: number;
};

export type SpringPreset = "bouncy" | "snappy" | "calm";
export type SpringGroup = "morph" | "tiles" | "pops" | "media" | "text" | "fade";

export const SPRING_PRESETS: Record<
  SpringPreset,
  Record<SpringGroup, SpringDials>
> = {
  bouncy: {
    morph: { stiffness: 560, damping: 22, mass: 0.8 },
    tiles: { stiffness: 520, damping: 22, mass: 0.8 },
    pops: { stiffness: 700, damping: 16, mass: 0.7 },
    media: { stiffness: 520, damping: 24, mass: 0.8 },
    text: { stiffness: 620, damping: 32, mass: 0.8 },
    fade: { stiffness: 420, damping: 42, mass: 0.8 },
  },
  snappy: {
    morph: { stiffness: 760, damping: 30, mass: 0.7 },
    tiles: { stiffness: 680, damping: 30, mass: 0.7 },
    pops: { stiffness: 820, damping: 24, mass: 0.65 },
    media: { stiffness: 680, damping: 32, mass: 0.7 },
    text: { stiffness: 760, damping: 40, mass: 0.7 },
    fade: { stiffness: 600, damping: 45, mass: 0.7 },
  },
  calm: {
    morph: { stiffness: 220, damping: 32, mass: 1 },
    tiles: { stiffness: 260, damping: 34, mass: 1 },
    pops: { stiffness: 380, damping: 40, mass: 0.9 },
    media: { stiffness: 280, damping: 36, mass: 1 },
    text: { stiffness: 420, damping: 42, mass: 1 },
    fade: { stiffness: 360, damping: 40, mass: 1 },
  },
};

export const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

export const lerp = (from: number, to: number, t: number) =>
  from + (to - from) * t;

export const smoothstep = (edge0: number, edge1: number, value: number) => {
  const span = edge1 - edge0;
  const t =
    span === 0 ? (value >= edge1 ? 1 : 0) : clamp01((value - edge0) / span);
  return t * t * (3 - 2 * t);
};

/** Motion transition for a dial group; reduced motion becomes a 120ms ease. */
export function springOptions(dials: SpringDials, reduced: boolean) {
  return reduced
    ? ({ type: "tween", duration: 0.12, ease: EASE } as const)
    : ({ type: "spring", ...dials } as const);
}
