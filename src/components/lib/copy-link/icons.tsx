import * as React from "react";
import { Copy, Pointer } from "../../icons/nucleo";

export function CopyGlyph({ size = 16 }: { size?: number }) {
  return <Copy width={size} height={size} aria-hidden focusable="false" />;
}

export function CursorGlyph({
  size = 18,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <Pointer
      width={size}
      height={size}
      className={className}
      aria-hidden
      focusable="false"
    />
  );
}
