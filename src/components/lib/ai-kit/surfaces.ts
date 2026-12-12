// AI kit surfaces: neutral greys with a faint raised relief, as Tailwind classes.
//
// Variable names match the rest of the library (--lib-*). Colour carries meaning only: success, critical
// and caution.
//
//   kit      the scheme itself: every variable, the text colour and the face. Goes on the root
//   card     one field pan, lifted off the page by a hairline and a soft drop
//   tray     a tray that holds a content pan: the tray is the only raised surface
//   trayPan  the pan inside it: flat, set apart by tone and a hairline
//   well     a sunken tray (code, arguments)
//   lift     a highlight inside a card: a step darker than it in light, a step lighter in dark
//   bubble   the user's message: a raised white pill in light, a tray pill in dark
//   num      tabular figures in the text face
//   focus    the keyboard focus ring

const scheme = [
  "[--lib-radius:20px]",
  "[--lib-inset:3px]",
  "[--lib-radius-inner:calc(var(--lib-radius)_-_var(--lib-inset))]",
  "[--lib-field:#fff] dark:[--lib-field:oklch(20.5%_0_none)]",
  "[--lib-tray:oklch(97%_0_none)] dark:[--lib-tray:oklch(26.9%_0_none)]",
  "[--lib-layer:oklch(92.2%_0_none)] dark:[--lib-layer:oklch(37.1%_0_none)]",
  "[--lib-ink:oklch(14.5%_0_none)] dark:[--lib-ink:oklch(98.5%_0_none)]",
  "[--lib-muted:oklch(55.6%_0_none)] dark:[--lib-muted:oklch(70.8%_0_none)]",
  "[--lib-faint:oklch(70.8%_0_none)] dark:[--lib-faint:oklch(55.6%_0_none)]",
  "[--lib-hover:oklch(95.6%_0_none)] dark:[--lib-hover:oklch(28.5%_0_none)]",
  "[--focus-ring:oklch(70.8%_0_none)]",
  "[--selected-base:oklch(26.9%_0_none)] dark:[--selected-base:oklch(87%_0_none)]",
  "[--selected-ink:#fff] dark:[--selected-ink:oklch(14.5%_0_none)]",
  "[--selected-muted:oklch(92.2%_0_none)] dark:[--selected-muted:oklch(37.1%_0_none)]",
  "[--key-base:oklch(20.5%_0_none)] dark:[--key-base:oklch(92.2%_0_none)]",
  "[--key-ink:#fafafa] dark:[--key-ink:oklch(14.5%_0_none)]",
  "[--success:#26794a] dark:[--success:#368657]",
  "[--success-text:#165d38] dark:[--success-text:#a5dfb8]",
  "[--success-soft:#dfefe4] dark:[--success-soft:#243c2e]",
  "[--critical:#ad3543] dark:[--critical:#f2959e]",
  "[--critical-text:#912d38] dark:[--critical-text:#ffb2b9]",
  "[--critical-soft:#f7e2e4] dark:[--critical-soft:#492c32]",
  "[--caution:#a8701a] dark:[--caution:#e3bd7b]",
  "[--caution-text:#7a5212] dark:[--caution-text:#f0d29e]",
  "[--caution-soft:#f8ecd6] dark:[--caution-soft:#3d3122]",
  "[--lip:rgb(255_255_255_/_75%)] dark:[--lip:rgb(255_255_255_/_6%)]",
  "[--raised:inset_0_1px_0_var(--lip),0_1px_1.5px_rgb(0_0_0_/_7%),0_0_0_0.5px_rgb(0_0_0_/_3%)] dark:[--raised:inset_0_1px_0_var(--lip),0_1px_1.5px_rgb(0_0_0_/_35%)]",
  "[--raised-dark:inset_0_1px_0_rgb(255_255_255_/_14%),0_1px_1.5px_rgb(0_0_0_/_22%)] dark:[--raised-dark:inset_0_1px_0_rgb(255_255_255_/_60%),0_1px_1.5px_rgb(0_0_0_/_40%)]",
  "[--raised-pan:0_1px_1.5px_rgb(0_0_0_/_5%),0_0_0_0.5px_rgb(0_0_0_/_3%)] dark:[--raised-pan:inset_0_1px_0_rgb(255_255_255_/_4%),0_1px_1.5px_rgb(0_0_0_/_30%)]",
  "[--raised-card:0_0_0_0.5px_rgb(0_0_0_/_5%),0_1px_2px_rgb(0_0_0_/_5%),0_8px_20px_-10px_rgb(0_0_0_/_12%)] dark:[--raised-card:inset_0_1px_0_rgb(255_255_255_/_5%),0_0_0_0.5px_rgb(0_0_0_/_55%),0_1px_2px_rgb(0_0_0_/_40%),0_10px_24px_-12px_rgb(0_0_0_/_60%)]",
  "[--pressed:inset_0_1px_1.5px_rgb(0_0_0_/_9%)] dark:[--pressed:inset_0_1px_1.5px_rgb(0_0_0_/_40%)]",
  "[--sunken:inset_0_1px_2px_rgb(0_0_0_/_6%)] dark:[--sunken:inset_0_1px_2px_rgb(0_0_0_/_30%)]",
].join(" ");

export const kit = {
  kit: `${scheme} text-[var(--lib-ink)] antialiased [font-family:var(--font-sans,system-ui),system-ui,sans-serif]`,
  card: "rounded-[var(--lib-radius)] bg-[var(--lib-field)] [box-shadow:var(--raised-card)]",
  tray: "bg-[var(--lib-tray)] [box-shadow:var(--raised-card)]",
  trayPan: "bg-[var(--lib-field)] [box-shadow:inset_0_0_0_1px_color-mix(in_oklab,var(--lib-ink)_7%,transparent)]",
  well: "bg-[var(--lib-tray)] [box-shadow:var(--sunken)]",
  lift: "bg-[var(--lib-hover)] [box-shadow:var(--raised)]",
  bubble: "bg-[var(--lib-field)] [box-shadow:var(--raised-card)] dark:bg-[var(--lib-tray)]",
  num: "tracking-[-0.005em] tabular-nums",
  focus: "outline-none focus-visible:[outline:2px_solid_var(--focus-ring)] focus-visible:[outline-offset:2px]",
} as const;
