# Contributing to Sick UI

Bug fixes, accessibility improvements and clearer docs are all welcome. For a new component, [open an issue](https://github.com/wtfdivyansh/sick-ui/issues/new) first so we can agree on the idea before you build it.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Set up

You need Node.js 24 and npm.

```sh
git clone https://github.com/wtfdivyansh/sick-ui.git
cd sick-ui
npm ci
npm run check
```

## Fix a component

1. Edit the source in `src`. Use relative imports.
2. Run `npm run check`. It type-checks the code, rebuilds `public/r` and checks every item.
3. Commit the source and the rebuilt files in `public/r` together.

## Add a component

1. Put the component under `src/components/lib`, with `"use client"` at the top of its entry file.
2. Add it to `registry.json` with a unique kebab-case name. List the entry file first, then every helper it imports. Each target is `@ui/sick-ui/` followed by the path below `src/`.
3. Add its packages at exact versions, both in the item and in this repository's dev dependencies. Leave out React and React DOM. Include only the CSS variables it needs.
4. Add it to the table in `README.md` and to `CHANGELOG.md`.
5. Run `npm run check`.

If you rename or remove an item, delete its old file from `public/r`.

## Test the install

From a separate project that has shadcn set up, run:

```sh
npx shadcn@4.23.0 add /absolute/path/to/sick-ui/public/r/your-item.json
```

Then check:

- The import works and the component renders.
- Everything can be reached and used with a keyboard, with a visible focus.
- Light and dark themes both look right.
- Reduced motion is respected.
- It still works at phone width and by touch.
- It installs cleanly next to another component that shares a helper.

## Open a pull request

Say what changed and why, and how you tested it. Add a short recording if the motion or layout changed.

Only submit work you have the right to share. Your contribution is licensed under this project's [license](LICENSE). If you adapted someone else's code, keep their notice in the file and add it to [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
