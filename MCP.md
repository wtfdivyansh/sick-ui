# Use Sick UI with AI assistants

The shadcn MCP server lets assistants such as Claude Code, Cursor, VS Code, Codex and OpenCode browse this registry and install from it.

## Set up

1. Start in a React 19 project with [shadcn](https://ui.shadcn.com/docs/installation) and Tailwind CSS 4.
2. Add Sick UI to `components.json`, next to any registries you already have:

   ```json
   {
     "registries": {
       "@sick": "https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/{name}.json"
     }
   }
   ```

3. Connect your assistant. Replace `claude` with `cursor`, `vscode`, `codex` or `opencode` if you use one of those:

   ```sh
   npx shadcn@4.23.0 mcp init --client claude
   ```

4. Restart the assistant.

## Try it

- "Show me the components in the @sick registry."
- "Add @sick/knob-slider and use it for volume."
- "Install @sick/verify-pill on the sign-in page."

Ask your assistant to show the diff before it replaces a file you have edited. Sick UI components share some helper files.

## If it doesn't work

- **No components listed:** check that the registry URL contains `{name}`, then restart the assistant.
- **Import not found:** components install inside your `ui` folder under `sick-ui/`. See [the import path](README.md#import-it).

The full list is in the [README](README.md#components) and in [registry.json](https://raw.githubusercontent.com/wtfdivyansh/sick-ui/main/public/r/registry.json).
