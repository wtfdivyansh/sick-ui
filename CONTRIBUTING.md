# Contributing to Sick UI

Use Node.js 24 and npm. Run `npm ci` and `npm run check` from the repository root.

1. Add your React component under `src/components/lib`. Use relative imports and keep demo data separate. Include the client directive when required.
2. Add a unique kebab-case name in `registry.json`. List the entry file first, then every helper it imports. Map each source path below `src/` to the same path below `@ui/sick-ui/`.
3. Include runtime packages in the item's dependencies and install them as dev dependencies here. React and React DOM come from the host app. Include only the CSS variables your item needs.
4. Run `npm run check` to type-check, rebuild and verify each item. Commit generated files under `public/r` with the change. Remove stale output when renaming an item.
5. In a separate shadcn project, run `npx shadcn@4.23.0 add /absolute/path/to/public/r/your-item.json`. Verify the import, keyboard behavior, reduced motion and light and dark themes. Try an installation alongside another item that shares a helper.

Include a usage example and test results in your pull request. Only submit code and assets you have the right to distribute under this project's license. Document any external services and required attribution.
