# pop-mcp source snapshot

This folder is a copy of the parts of [getpopapi/pop-mcp](https://github.com/getpopapi/pop-mcp) that the plugin is built from.

- Version: 2.1.0
- Commit: `e77d4966959df2e0a9712f71d7819aed9d2c6dfb`
- The files in `src/`, `package.json`, `tsconfig.json` and `LICENSE` are identical to that commit. Do not edit them here: change pop-mcp first, then copy.
- Left out because the plugin does not use them: `src/cli.ts`, `src/mcpServer.ts`, `src/mcpHandler.ts`, `src/tools/onboarding.ts` and the tests. Run the tests in pop-mcp.
- `package-lock.json` is newer than the one in that commit. It was refreshed with `npm update`, inside the version ranges of `package.json`, to pick up security fixes.

The plugin starts the server from `scripts/stdio.ts`. The README explains how to rebuild.
