import { bindLayer, definePrimitive, type LayerDismissReason } from "@ui-sdk/core";

/* A non-modal dialog drawn in place, like a detail view that grows out of the row it belongs to.
   ui-sdk's Dialog moves its content to the top layer, which would cut it off from that growth.
   This one only joins the shared layer stack, so Escape closes it in the same order as every other
   popup; outside presses close it only when asked. Focus on open stays the component's choice. */

type InlineDialogOptions = {
  onClose?: (reason: LayerDismissReason, event?: Event) => void;
  closeOnOutsidePress?: boolean;
};

const inlineDialog = definePrimitive({
  name: "inline-dialog",
  options: { onClose: "callback", closeOnOutsidePress: "boolean" },
  // The parameter only types the options; there is no state.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  state: (_options: InlineDialogOptions) => ({}),
  api: (context) => ({
    dismiss(reason: LayerDismissReason, event?: Event) {
      if (reason === "outside-press" && !context.options().closeOnOutsidePress) return;
      context.options().onClose?.(reason, event);
    },
  }),
  slots: (slot) => ({
    root: slot({
      role: "dialog",
      bind: (el, { api }) => bindLayer(el, { onDismiss: (reason, event) => api.dismiss(reason, event) }),
    }),
  }),
  agent: { actions: [] },
});

export { inlineDialog, type InlineDialogOptions };
