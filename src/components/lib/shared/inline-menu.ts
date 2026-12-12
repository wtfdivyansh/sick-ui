import {
  bindLayer,
  createChange,
  createRovingFocus,
  definePrimitive,
  keepFocus,
  type ChangeDetails,
} from "@ui-sdk/core";

/* A menu button whose menu stays where the component draws it: no popup positioning and no top layer,
   so a menu that morphs out of its trigger keeps its shape. ui-sdk's own Menu puts its content in the
   top layer, which would pull it off the morphing surface. Behaviour follows the APG menu button:
   Enter, Space or ArrowDown open on the first item, ArrowUp on the last; arrows, Home and End move
   between items; Escape and outside presses close (in the shared layer stack); Tab closes. */

type Reason = "trigger-press" | "escape-key" | "outside-press" | "item-press" | "focus-out";

type InlineMenuOptions = {
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: ChangeDetails<Reason>) => void;
  onAction?: (value: string, event?: Event) => void;
};

const inlineMenu = definePrimitive({
  name: "inline-menu",
  options: {
    open: "boolean",
    defaultOpen: "boolean",
    onOpenChange: "callback",
    onAction: "callback",
  },
  controlled: ["open"],
  state: (options: InlineMenuOptions) => ({
    open: options.open ?? options.defaultOpen ?? false,
    focused: null as string | null,
  }),
  sync: (options) => (options.open === undefined ? {} : { open: options.open }),
  api: (context) => {
    const change = createChange(context);
    let triggerEl: HTMLElement | null = null;
    let menuEl: HTMLElement | null = null;
    const roving = createRovingFocus(context, {
      slot: "item",
      key: "focused",
      orientation: () => "vertical",
      loop: () => true,
    });
    const setOpen = (open: boolean, reason: Reason, event?: Event) => change("open", open, { reason, event });
    return {
      roving,
      registerTrigger: (el: HTMLElement | null) => (triggerEl = el),
      registerMenu: (el: HTMLElement | null) => (menuEl = el),
      trigger: () => triggerEl,
      menu: () => menuEl,
      setOpen,
      close(reason: Reason, event?: Event) {
        // The menu may stay mounted for a closing animation, so move focus back now rather than
        // waiting for it to unmount; after an outside press, focus stays where the person pressed.
        const inside = !!menuEl?.contains(document.activeElement);
        setOpen(false, reason, event);
        if (inside) triggerEl?.focus({ preventScroll: true });
        else keepFocus(() => triggerEl ?? undefined);
      },
      choose(value: string, event?: Event) {
        context.options().onAction?.(value, event);
        setOpen(false, "item-press", event);
        triggerEl?.focus({ preventScroll: true });
      },
    };
  },
  slots: (slot) => ({
    root: slot({}),
    trigger: slot({
      role: "button",
      focus: "native",
      attrs: (state) => ({
        type: "button",
        "aria-haspopup": "menu",
        "aria-expanded": String(state.open),
      }),
      press: ({ api, store }, event) => api.setOpen(!store.get().open, "trigger-press", event),
      on: {
        keydown: (event, { api, store }) => {
          if ((event.key === "ArrowDown" || event.key === "ArrowUp") && !store.get().open) {
            event.preventDefault();
            api.setOpen(true, "trigger-press", event);
          }
        },
      },
      bind: (el, { api }) => {
        api.registerTrigger(el);
        return () => api.registerTrigger(null);
      },
    }),
    menu: slot({
      role: "menu",
      keys: ["ArrowDown", "ArrowUp", "Home", "End", "Tab"],
      attrs: () => ({ tabindex: "-1" }),
      on: {
        keydown: (event, { api }) => {
          if (event.key === "Tab") {
            api.setOpen(false, "focus-out", event);
            return;
          }
          const target = event.target as HTMLElement;
          // From the menu itself (opened by pointer), the arrows land on the first or last item.
          if (target.getAttribute("role") === "menu") {
            const items = [...target.querySelectorAll<HTMLElement>('[role="menuitem"], [role="menuitemradio"]')];
            const first = event.key === "ArrowUp" || event.key === "End" ? items[items.length - 1] : items[0];
            if (first && event.key !== "Tab") {
              event.preventDefault();
              first.focus({ preventScroll: true });
            }
            return;
          }
          if (api.roving.keydown(event, target)) event.preventDefault();
        },
      },
      bind: (el, part) => {
        part.api.registerMenu(el);
        // Join the layer stack only while open, so a menu kept mounted for its closing morph
        // doesn't take Escape or outside presses from anything else.
        let release: (() => void) | null = null;
        const sync = () => {
          const open = part.store.get().open;
          if (open && !release) {
            release = bindLayer(el, {
              contains: (target) => !!part.api.trigger()?.contains(target),
              onDismiss: (reason, event) => part.api.close(reason === "escape-key" ? "escape-key" : "outside-press", event),
            });
          } else if (!open && release) {
            release();
            release = null;
          }
        };
        sync();
        const unsubscribe = part.store.subscribe(sync);
        return () => {
          unsubscribe();
          release?.();
          part.api.registerMenu(null);
        };
      },
    }),
    // An item given `checked` is one choice of a radio set (menuitemradio).
    item: slot<{ value: string; checked?: boolean }>({
      props: { value: "string", checked: "boolean" },
      role: (_state, part) => (part.props.checked === undefined ? "menuitem" : "menuitemradio"),
      roles: ["menuitem", "menuitemradio"],
      focus: "roving",
      attrs: (state, part) => ({
        tabindex: part.api.roving.tabIndex(state, part),
        "aria-checked": part.props.checked === undefined ? undefined : String(part.props.checked),
      }),
      press: ({ api, key }, event) => api.choose(key, event),
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: { actions: ["choose"] },
});

export { inlineMenu, type InlineMenuOptions };
