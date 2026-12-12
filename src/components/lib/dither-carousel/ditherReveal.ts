/* Geometry and painting for DitherCarousel's circular dither reveal.
   All public geometry is in CSS pixels; the painter rasterises in device
   pixels so the Bayer cells land on whole pixels. */

export type DitherMatrixSize = 2 | 4 | 8;
export type DitherFalloff = "linear" | "smoothstep" | "easeIn" | "easeOut" | "power";

export type Point = { x: number; y: number };
export type RectLike = { left: number; top: number; width: number; height: number };

const BAYER_2 = [
  [0, 2],
  [3, 1],
];

const BAYER_4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

const BAYER_8 = [
  [0, 32, 8, 40, 2, 34, 10, 42],
  [48, 16, 56, 24, 50, 18, 58, 26],
  [12, 44, 4, 36, 14, 46, 6, 38],
  [60, 28, 52, 20, 62, 30, 54, 22],
  [3, 35, 11, 43, 1, 33, 9, 41],
  [51, 19, 59, 27, 49, 17, 57, 25],
  [15, 47, 7, 39, 13, 45, 5, 37],
  [63, 31, 55, 23, 61, 29, 53, 21],
];

/* Half-step normalisation keeps every threshold strictly between 0 and 1:
   coverage 1 fills every cell, coverage 0 fills none. */
function normaliseBayer(matrix: number[][]): number[][] {
  const size = matrix.length;
  const total = size * size;
  return matrix.map((row) => row.map((value) => (value + 0.5) / total));
}

export const BAYER_MATRICES: Record<DitherMatrixSize, number[][]> = {
  2: normaliseBayer(BAYER_2),
  4: normaliseBayer(BAYER_4),
  8: normaliseBayer(BAYER_8),
};

const clamp01 = (value: number) => (value < 0 ? 0 : value > 1 ? 1 : value);

/* Deterministic 0..1 hash of an integer cell coordinate. No clock, no
   Math.random: a cell keeps its wobble and threshold for every frame and
   across resizes. */
export function cellHash(x: number, y: number, seed = 0): number {
  let h = Math.imul(x + 1, 0x27d4eb2d) ^ Math.imul(y + 1, 0x165667b1) ^ seed;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 0xffffffff;
}

/**
 * The source rectangle object-fit: cover would use. Drawing this rect into the
 * full box crops exactly like the DOM image, so the canvas and the base image
 * line up at every aspect ratio.
 */
export function coverSourceRect(
  imageWidth: number,
  imageHeight: number,
  boxWidth: number,
  boxHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  if (imageWidth <= 0 || imageHeight <= 0 || boxWidth <= 0 || boxHeight <= 0) {
    return { sx: 0, sy: 0, sw: Math.max(1, imageWidth), sh: Math.max(1, imageHeight) };
  }

  const imageRatio = imageWidth / imageHeight;
  const boxRatio = boxWidth / boxHeight;

  if (imageRatio > boxRatio) {
    const sw = imageHeight * boxRatio;
    return { sx: (imageWidth - sw) / 2, sy: 0, sw, sh: imageHeight };
  }

  const sh = imageWidth / boxRatio;
  return { sx: 0, sy: (imageHeight - sh) / 2, sw: imageWidth, sh };
}

export function originFromButton(photo: RectLike, button: RectLike): Point {
  return {
    x: button.left + button.width / 2 - photo.left,
    y: button.top + button.height / 2 - photo.top,
  };
}

export function originFromPointer(photo: RectLike, clientX: number, clientY: number): Point {
  return { x: clientX - photo.left, y: clientY - photo.top };
}

export function originAtCenter(width: number, height: number): Point {
  return { x: width / 2, y: height / 2 };
}

/** Distance from the origin to the farthest of the box's four corners. */
export function farthestCornerDistance(origin: Point, width: number, height: number): number {
  const corners = [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ];
  let farthest = 0;
  for (const [x, y] of corners) {
    const distance = Math.hypot(x - origin.x, y - origin.y);
    if (distance > farthest) farthest = distance;
  }
  return farthest;
}

/**
 * Coverage for one cell. Inside the head (u >= 1) the new image is solid; the
 * feather band thins it out; outside the head it is clear. The power applies to
 * every curve, matching the dial's "falloff power".
 */
export function falloffCurve(
  t: number,
  curve: DitherFalloff,
  power: number
): number {
  const u = Math.pow(clamp01(t), Math.max(0.05, power));
  switch (curve) {
    case "linear":
      return u;
    case "smoothstep":
      return u * u * (3 - 2 * u);
    case "easeIn":
      return u * u;
    case "easeOut":
      return 1 - (1 - u) * (1 - u);
    case "power":
      return u;
  }
}

export type CoverageInput = {
  /** Distance from the origin to the cell centre, in the same unit as the rest. */
  distance: number;
  /** Current front distance. */
  headDistance: number;
  /** Width of the dithered fade band. */
  feather: number;
  falloff: DitherFalloff;
  falloffPower: number;
};

export function revealCoverage({
  distance,
  headDistance,
  feather,
  falloff,
  falloffPower,
}: CoverageInput): number {
  if (feather <= 0) return distance <= headDistance ? 1 : 0;
  const u = (headDistance - distance) / feather;
  if (u >= 1) return 1;
  if (u <= 0) return 0;
  return falloffCurve(u, falloff, falloffPower);
}

export type PaintDitherRevealOptions = {
  canvas: HTMLCanvasElement;
  image: HTMLImageElement;
  /** Photo area in CSS pixels. */
  width: number;
  height: number;
  dpr: number;
  /** Square cell edge in CSS pixels. */
  cellSize: number;
  matrixSize: DitherMatrixSize;
  /** 0..1 reveal progress. */
  progress: number;
  /** Click origin in CSS pixels, relative to the photo area. */
  origin: Point;
  feather: number;
  falloff: DitherFalloff;
  falloffPower: number;
  /** 0..1 amount of deterministic edge wobble. */
  wobble: number;
  /** 0..1 amount of deterministic threshold jitter. */
  jitter: number;
  /** Incoming-image scale at p = 0. Reaches exactly 1 at p = 1. */
  settle: number;
};

/**
 * Paints one frame: one path of revealed cells filled in a single pass, then
 * the incoming photo masked into those pixels with source-in. The canvas only
 * ever holds revealed photo pixels, never an opaque copy of the image.
 */
export function paintDitherReveal(options: PaintDitherRevealOptions): void {
  const {
    canvas,
    image,
    width,
    height,
    dpr,
    cellSize,
    matrixSize,
    origin,
    feather,
    falloff,
    falloffPower,
    wobble,
    jitter,
    settle,
  } = options;
  const progress = clamp01(options.progress);

  const bufferWidth = Math.max(1, Math.round(width * dpr));
  const bufferHeight = Math.max(1, Math.round(height * dpr));
  if (canvas.width !== bufferWidth) canvas.width = bufferWidth;
  if (canvas.height !== bufferHeight) canvas.height = bufferHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, bufferWidth, bufferHeight);

  if (progress <= 0 || !image) return;

  /* Whole-pixel cells keep the stepped edge crisp. */
  const cell = Math.max(1, Math.round(cellSize * dpr));
  const cols = Math.ceil(bufferWidth / cell);
  const rows = Math.ceil(bufferHeight / cell);
  const bayer = BAYER_MATRICES[matrixSize];
  const bayerSize = matrixSize;

  const originX = origin.x * dpr;
  const originY = origin.y * dpr;
  const featherPx = Math.max(1, feather * dpr);
  const wobbleAmount = Math.max(0, wobble);
  const fineWobble = cell * 1.35 * wobbleAmount;
  const coarseWobble = featherPx * 0.22 * wobbleAmount;
  const maxWobble = fineWobble + coarseWobble;

  const maxDistance = farthestCornerDistance(
    { x: originX, y: originY },
    bufferWidth,
    bufferHeight
  );
  /* The extra maxWobble guarantees the final frame covers the farthest corner
     even when its wobble pushes it outwards. */
  const headDistance =
    progress * (maxDistance + featherPx + maxWobble);

  const jitterAmount = clamp01(jitter) * 0.35;
  const path = new Path2D();
  let paintedCells = 0;

  for (let row = 0; row < rows; row += 1) {
    const y = row * cell + cell / 2;
    const dy = y - originY;
    let runStart = -1;

    for (let col = 0; col < cols; col += 1) {
      const x = col * cell + cell / 2;
      const dx = x - originX;

      /* Two octaves of deterministic wobble: cell-scale raggedness plus broad
         lobes, so the edge is organic rather than a mathematically perfect
         circle. */
      const fine = cellHash(col, row, 0x9e3779b1) * 2 - 1;
      const coarse = cellHash(col >> 3, row >> 3, 0x85ebca6b) * 2 - 1;
      const distance =
        Math.hypot(dx, dy) + fine * fineWobble + coarse * coarseWobble;

      const coverage = revealCoverage({
        distance,
        headDistance,
        feather: featherPx,
        falloff,
        falloffPower,
      });

      let painted = false;
      if (coverage > 0) {
        let threshold = bayer[row % bayerSize][col % bayerSize];
        if (jitterAmount > 0) {
          threshold += (cellHash(col, row, 0xc2b2ae35) * 2 - 1) * jitterAmount;
        }
        threshold = threshold < 0.0001 ? 0.0001 : threshold > 0.9999 ? 0.9999 : threshold;
        painted = threshold < coverage;
      }

      if (painted) {
        paintedCells += 1;
        if (runStart < 0) runStart = col;
      } else if (runStart >= 0) {
        path.rect(runStart * cell, row * cell, (col - runStart) * cell + 0.5, cell + 0.5);
        runStart = -1;
      }
    }

    if (runStart >= 0) {
      path.rect(runStart * cell, row * cell, (cols - runStart) * cell + 0.5, cell + 0.5);
    }
  }

  if (paintedCells === 0) return;

  /* One fill for every revealed cell. */
  ctx.fillStyle = "#000000";
  ctx.fill(path);

  /* Replace the mask's colour with the actual incoming photo. */
  ctx.globalCompositeOperation = "source-in";
  const settleScale = 1 + (Math.max(1, settle) - 1) * (1 - progress);
  const source = coverSourceRect(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    bufferWidth,
    bufferHeight
  );

  ctx.save();
  if (settleScale !== 1) {
    ctx.translate(bufferWidth / 2, bufferHeight / 2);
    ctx.scale(settleScale, settleScale);
    ctx.translate(-bufferWidth / 2, -bufferHeight / 2);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    source.sx,
    source.sy,
    source.sw,
    source.sh,
    0,
    0,
    bufferWidth,
    bufferHeight
  );
  ctx.restore();

  ctx.globalCompositeOperation = "source-over";
}
