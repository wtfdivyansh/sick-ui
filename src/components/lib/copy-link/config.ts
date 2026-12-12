export type CopyStatus = "idle" | "copied" | "resetting" | "error";
export type LinkFont = "mono" | "sans";
export type FlightType = "spring" | "tween";
export type DragProfile = "even" | "human";
export type SelectionTone = "accent" | "neutral";

export type CopyLinkDials = {
  trayWidth: number;
  trayHeight: number;
  trayPad: number;
  trayRadius: number;

  pillPadX: number;
  iconSize: number;
  iconGap: number;

  linkFont: LinkFont;
  linkSize: number;
  showProtocol: boolean;

  holdMs: number;
  speed: number;
  resetMs: number;
  errorHoldMs: number;
  pauseOnHover: boolean;
  allowRecopy: boolean;

  enterScale: number;
  enterBlur: number;
  enterY: number;
  enterStagger: number;
  exitMs: number;
  exitScale: number;
  charStiffness: number;
  charDamping: number;
  charMass: number;

  widthStiffness: number;
  widthDamping: number;
  widthMass: number;
  pressStiffness: number;
  pressDamping: number;

  morphMs: number;
  morphRotate: number;
  morphBlur: number;
  iconReturnDelay: number;

  cursorSize: number;
  flightType: FlightType;
  flightMs: number;
  flightBounce: number;
  arcStrength: number;
  arcPeak: number;
  aimMs: number;
  pressScale: number;
  pressMs: number;
  dragSpeed: number;
  dragMin: number;
  dragMax: number;
  dragProfile: DragProfile;
  wobble: number;
  snapToChars: boolean;
  holdAfterMs: number;
  cursorFadeMs: number;

  selectionTone: SelectionTone;
  selectionRadius: number;
  selectionPadX: number;
  selectionPadY: number;
  deselectMs: number;
  deselectFade: boolean;
  deselectCursor: boolean;
  highlightWave: boolean;

  liquid: boolean;
  startLevel: number;
  baseAmp: number;
  waveLength: number;
  flowSpeed: number;
  sloshKick: number;
  sloshStiffness: number;
  sloshDamping: number;
  widthTilt: number;
  bubbleCount: number;
  bubbleMinLevel: number;
  gooBlur: number;
  gooContrast: number;
  liquidFadeMs: number;
  liquidIntensity: number;

  simulateFailure: boolean;
};

export const LABEL_FONT = "font-sans text-[13px] font-medium leading-none";

export const DEFAULT_DIALS: CopyLinkDials = {
  trayWidth: 400,
  trayHeight: 48,
  // design.md: 4px inset between the tray and the pans inside it, so the
  // 14px outer radius steps down to 10px on the link pan.
  trayPad: 4,
  trayRadius: 14,

  // The copy pill is not its own size: it fills the tray's inner height
  // (trayHeight − 2 × trayPad) and takes the tray's inner radius, so both the
  // height and the radius dials move the pill with the link pan.
  pillPadX: 15,
  iconSize: 20,
  iconGap: 10,

  linkFont: "mono",
  linkSize: 13,
  showProtocol: true,

  holdMs: 3000,
  speed: 1,
  resetMs: 650,
  errorHoldMs: 2000,
  pauseOnHover: false,
  allowRecopy: false,

  enterScale: 0.5,
  enterBlur: 6,
  enterY: 0,
  enterStagger: 28,
  exitMs: 150,
  exitScale: 0.6,
  charStiffness: 420,
  charDamping: 30,
  charMass: 0.9,

  widthStiffness: 360,
  widthDamping: 26,
  widthMass: 0.9,
  pressStiffness: 600,
  pressDamping: 28,

  morphMs: 200,
  morphRotate: 14,
  morphBlur: 3,
  iconReturnDelay: 120,

  cursorSize: 18,
  flightType: "spring",
  flightMs: 500,
  flightBounce: 0.25,
  arcStrength: 0.25,
  arcPeak: 0.5,
  aimMs: 120,
  pressScale: 0.88,
  pressMs: 90,
  dragSpeed: 520,
  dragMin: 450,
  dragMax: 900,
  dragProfile: "human",
  wobble: 1.2,
  snapToChars: true,
  holdAfterMs: 140,
  cursorFadeMs: 220,

  selectionTone: "accent",
  selectionRadius: 4,
  selectionPadX: 2,
  selectionPadY: 1,
  deselectMs: 420,
  deselectFade: true,
  deselectCursor: false,
  highlightWave: true,

  liquid: true,
  startLevel: 0.14,
  baseAmp: 2.2,
  waveLength: 0.9,
  flowSpeed: 1.4,
  sloshKick: 0.8,
  sloshStiffness: 140,
  sloshDamping: 7,
  widthTilt: 1,
  bubbleCount: 6,
  bubbleMinLevel: 0.2,
  gooBlur: 2.2,
  gooContrast: 14,
  liquidFadeMs: 280,
  liquidIntensity: 1,

  simulateFailure: false,
};

export type CopyLinkLabels = {
  idle: string;
  copied: string;
  error: string;
};

export type SelectionMetrics = {
  parentLeft: number;
  parentTop: number;
  textLeftLocal: number;
  textCenterY: number;
  selLeft: number;
  selTop: number;
  selHeight: number;
  fullWidth: number;
  visibleWidth: number;
  charEdges: number[];
  charMids: number[];
};
