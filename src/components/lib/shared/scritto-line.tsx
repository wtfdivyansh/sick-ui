"use client";

import * as React from "react";
import Scritto from "@scritto/react";

const useIsoLayoutEffect =
  typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/**
 * Scritto turns wrapping on for any text with a space in it, from inside its shadow root where no
 * outside style can win. Its box is narrower than the text while it changes, so the text would fold
 * onto a second line. This rule goes in beside its own and keeps the text whole.
 */
const RULE = ":host([data-wrap]) { white-space: nowrap !important; }";
let sheet: CSSStyleSheet | undefined;

/** Scritto for labels that live on one line, whatever the text. */
export function ScrittoLine(props: React.ComponentProps<typeof Scritto>) {
  const ref = React.useRef<HTMLSpanElement>(null);

  useIsoLayoutEffect(() => {
    const root = ref.current?.querySelector("scritto-text")?.shadowRoot;
    if (!root) return;
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(RULE);
    }
    if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets.push(sheet);
  }, []);

  return (
    <span ref={ref} className="w-max shrink-0 whitespace-nowrap">
      {/* Leaving letters fade by themselves instead of being sliced at the edge of the new, shorter text. */}
      <Scritto edgeFade="never" {...props} />
    </span>
  );
}
