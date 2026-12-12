// The motion every component here shares.

// iOS-style curve and spring: a quick start that glides to rest, with the faintest settle.
export const EASE_OUT = [0.32, 0.72, 0, 1] as const;
export const SPRING = { type: "spring", visualDuration: 0.42, bounce: 0.1 } as const;
