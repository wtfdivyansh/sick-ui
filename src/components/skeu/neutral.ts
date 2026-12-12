// The neutral scheme: plain greys bound to the --lib-* tokens, light and dark, as Tailwind classes.
// Put it on a component's root.
export const neutral = [
  "[--lib-field:#ffffff] dark:[--lib-field:var(--color-neutral-900)]",
  "[--lib-tray:var(--color-neutral-100)] dark:[--lib-tray:var(--color-neutral-800)]",
  "[--lib-layer:var(--color-neutral-200)] dark:[--lib-layer:var(--color-neutral-700)]",
  "[--lib-ink:var(--color-neutral-950)] dark:[--lib-ink:var(--color-neutral-50)]",
  "[--lib-muted:var(--color-neutral-500)] dark:[--lib-muted:var(--color-neutral-400)]",
  "[--focus-ring:var(--color-neutral-400)]",
  "[--selected-base:var(--color-neutral-800)] dark:[--selected-base:var(--color-neutral-300)]",
  "[--selected-ink:#ffffff] dark:[--selected-ink:var(--color-neutral-950)]",
  "[--selected-muted:var(--color-neutral-200)] dark:[--selected-muted:var(--color-neutral-700)]",
  "[--key-base:var(--color-neutral-900)] dark:[--key-base:var(--color-neutral-800)]",
].join(" ");
