// Start file of the MCP server that ships with the Claude plugin.
//
// It registers the invoice tools of pop-mcp. Differences from pop-mcp's own
// src/cli.ts and src/mcpServer.ts:
// - the account onboarding tools are left out. Accounts are created on popapi.io.
// - legacy: "serve" also accepts clients that still use the MCP versions before
//   2026-07-28. src/cli.ts refuses them.
// - it always starts. src/cli.ts only starts when its path equals argv[1], which
//   is never true in this CommonJS bundle or behind a symbolic link.
// - the invoice and status tools are corrected by scripts/corrections.ts.
import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { getApiKey, getEnvironment } from "../references/pop-mcp/src/client.js";
import { registerAdvancedTools } from "../references/pop-mcp/src/tools/advanced.js";
import { registerInvoiceTools } from "../references/pop-mcp/src/tools/invoices.js";
import { registerStatusTools } from "../references/pop-mcp/src/tools/status.js";
import { withCorrections, withStatusCorrections } from "./corrections.js";

try {
  const context = { apiKey: getApiKey(), environment: getEnvironment() };
  serveStdio(
    () => {
      const server = new McpServer({ name: "pop-mcp", version: "2.1.0" });
      registerInvoiceTools(withCorrections(server, context), context);
      registerStatusTools(withStatusCorrections(server), context);
      registerAdvancedTools(server, context);
      return server;
    },
    { legacy: "serve" }
  );
  process.stderr.write("POP MCP Server running on stdio\n");
} catch (error: unknown) {
  process.stderr.write(`Fatal error: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
