let warmed = false;

/**
 * The first sound on a page starts the browser's audio, and Chrome stops everything for over 100ms
 * while it does, usually just as something begins to move. Asking for the speaker ahead of time gets
 * that over with in the background. It plays nothing and asks for nothing.
 */
export function warmSound() {
  if (warmed || typeof Audio === "undefined") return;
  warmed = true;
  const speaker = new Audio() as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
  speaker.setSinkId?.("").catch(() => {});
}
