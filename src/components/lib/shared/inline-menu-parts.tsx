"use client";

import { createParts } from "@ui-sdk/react/primitive";
import { inlineMenu } from "./inline-menu";

const {
  Root: InlineMenu,
  Trigger: InlineMenuTrigger,
  Menu: InlineMenuContent,
  Item: InlineMenuItem,
} = createParts(inlineMenu, { root: "div", trigger: "button", menu: "div", item: "button" });

export { InlineMenu, InlineMenuContent, InlineMenuItem, InlineMenuTrigger };
