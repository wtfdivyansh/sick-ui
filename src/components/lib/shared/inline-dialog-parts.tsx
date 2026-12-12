"use client";

import { createParts } from "@ui-sdk/react/primitive";
import { inlineDialog } from "./inline-dialog";

const { Root: InlineDialog } = createParts(inlineDialog, { root: "div" });

export { InlineDialog };
