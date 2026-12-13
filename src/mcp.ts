import type { ExportAgent } from "./export-job.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { inspect, type Archive } from "./archive.js";
import type { prepareConversion } from "./conversion.js";
import { profiles } from "./profiles.js";

export async function serve(archive: Archive) {
  const { source: _, ...summary } = inspect(archive).summary;
  const server = new McpServer({ name: "exa", version: "0.4.0" });
  server.registerTool(
    "exa_report",
    {
      description:
        "Report counts, coverage and integrity for the archive selected by the host at startup. No records or write actions.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify(summary) }],
      structuredContent: summary,
    }),
  );
  await server.connect(new StdioServerTransport());
}

/** Mount on an authenticated, per-owner transport. Never accept a job ID,
 * connector, URL, or authentication parameter from the agent. */
export function exportMcpServer(agent: ExportAgent) {
  const server = new McpServer({ name: "exa-export", version: "0.4.0" });
  for (const [name, description, run] of [
    [
      "exa_export",
      "Start the host-authorized read or continue a due retry. Wait for the owner in the host app if prompted. Never ask for credentials.",
      agent.advance,
    ],
    [
      "exa_status",
      "Check progress, coverage and the safe next action for this export.",
      agent.status,
    ],
  ] as const) {
    server.registerTool(
      name,
      {
        description,
        inputSchema: {},
        annotations: {
          readOnlyHint: name === "exa_status",
          destructiveHint: false,
          openWorldHint: name === "exa_export",
        },
      },
      async () => {
        const status = await run();
        return {
          content: [{ type: "text", text: JSON.stringify(status) }],
          structuredContent: { ...status },
        };
      },
    );
  }
  return server;
}

/** A read-only snapshot for one host-selected preview. Keep the renderer,
 * target, source paths, custom names, hashes and approval private. */
export function conversionMcpServer(
  report: Awaited<ReturnType<typeof prepareConversion>>["report"],
) {
  const server = new McpServer({ name: "exa-conversion", version: "0.4.0" });
  const {
    profile,
    records,
    validRows,
    expected,
    omittedValues,
    issues,
    blocked,
    output,
    warnings,
  } = report.summary;
  const summary = {
    profile: profiles().some((p) => p.name === profile) ? profile : "custom",
    records,
    validRows,
    expected,
    omittedValues,
    issues: { ...issues },
    blocked,
    output,
    warnings: [...warnings],
  };
  server.registerTool(
    "exa_conversion_report",
    {
      description:
        "Report counts, issues and omissions for the host-selected conversion preview. No records or write access.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => ({
      content: [{ type: "text", text: JSON.stringify(summary) }],
      structuredContent: summary,
    }),
  );
  return server;
}
