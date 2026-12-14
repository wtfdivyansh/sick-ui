# Working on Sick UI

This repository holds the source of 39 React components and the shadcn registry that installs them. There is no demo app here.

## Layout

- `src/components/lib`: the components. `src/components/*` and `src/lib` hold helpers they share.
- `registry.json`: every item, its files, packages, CSS variables and shared styles (`css`). Edit this by hand.
- `public/r`: built from `registry.json`. Never edit it by hand; commit it with the change that caused it.
- `scripts/check.mjs`: fails on a missing import, an undeclared package, stale output or a source file no item uses.

## Commands

Use Node.js 24.

```sh
npm ci
npm run check
```

`npm run check` type-checks, rebuilds the registry and verifies it. Run it before you finish any change.

## Rules

- Use relative imports inside `src`. Path aliases break after installation.
- Put `"use client"` at the top of every component entry file.
- List the entry file first in an item, then every helper it imports. Keep each target as `@ui/sick-ui/` plus the path below `src/`.
- Pin exact package versions in `registry.json`. Don't list React or React DOM.
- Keep existing component names, exports and props working. People have installed them.
- Support keyboard use, light and dark themes, and reduced motion.
- Keep copied code's license notice and list it in `THIRD_PARTY_NOTICES.md`.
- Only add components the maintainer has asked to release here.
- Add user-facing changes to `CHANGELOG.md` and new components to the table in `README.md`.
