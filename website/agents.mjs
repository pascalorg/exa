import { agentFolders } from "../dist/agent-setup.js";
import { icon, escape, copy } from "./ui.mjs";

// Keep host-specific paths and their documentation together. The last three
// entries expose a programming interface rather than discovering SKILL.md.
export const hosts = [
  [
    "claude",
    "Claude Code",
    "https://code.claude.com/docs/en/skills",
    agentFolders.claude,
  ],
  [
    "codex",
    "Codex",
    "https://developers.openai.com/codex/skills/",
    agentFolders.codex,
  ],
  [
    "opencode",
    "OpenCode",
    "https://opencode.ai/docs/skills/",
    ".opencode/skills",
  ],
  [
    "gemini",
    "Gemini CLI",
    "https://geminicli.com/docs/cli/skills/",
    agentFolders.gemini,
  ],
  ["openclaw", "OpenClaw", "https://docs.openclaw.ai/tools/skills", "skills"],
  [
    "hermesagent",
    "Hermes",
    "https://hermes-agent.nousresearch.com/docs/user-guide/features/skills/",
    "~/.hermes/skills",
  ],
  [
    "prime",
    "Prime Agent",
    "https://github.com/PrimeIntellect-ai/prime-agent/blob/main/packages/coding-agent/docs/skills.md",
    ".prime/agent/skills",
  ],
  ["pi", "Pi", "https://docs.pi.dev/latest/skills", ".pi/skills"],
  [
    "antigravity",
    "Antigravity",
    "https://antigravity.google/docs/skills/",
    ".agents/skills",
  ],
  [
    "vercel",
    "AI SDK",
    "https://ai-sdk.dev/docs/ai-sdk-core/tools-and-tool-calling",
  ],
  [
    "langgraph",
    "LangGraph",
    "https://docs.langchain.com/oss/javascript/langgraph/functional-api",
  ],
  [
    "mcp",
    "MCP",
    "https://modelcontextprotocol.io/docs/develop/connect-local-servers",
  ],
];
// The first message works in a plain chat. Local tools are optional until
// the agent actually needs a parser, profile or connection.
export function requestText(host) {
  const setup = host ? agentFile(host[0]) : "SETUP.md";
  return `Help me export my whole account{{service}} with EXA. Ask for any missing details, including where to save my private archive.

Use ./SKILL.md if available. Inventory my files, records, settings, history and links. Prefer native exports and official APIs. Use only authorized tools. Leave sign-in and verification to me.

Verify the archive offline and report gaps. Keep the source unchanged. Ask before installing tools (./${setup}) or importing anything.`;
}

export function setupText(pkg, host) {
  const folder = host?.[3];
  const label = host ? " for " + host[1] : "";
  const id = host?.[0];
  const install = folder
    ? `If I want persistent skills, copy the seven complete skill folders from node_modules/@pascal-app/exa-tools/skills/ into ${folder}/ ${folder.startsWith("~") ? "in my user profile, only after confirming this user-wide change" : "in this workspace"}. Include references, skip existing folders and report conflicts. Tell me if I need to reload the agent.`
    : "Use the bundled skills in node_modules/@pascal-app/exa-tools/skills/ in place. If your host supports skills, offer to register the seven folders with their references. Never overwrite existing skills.";
  const start = `# Use EXA${label}

Start with the [export skill](./SKILL.md). Use the owner’s requested scope and the tools already available. See the [field notes](./knowledge.json) for recovery ideas. If a link is unavailable, outline the inventory from the request and explain which source file or connection you need. Leave sign-in and MFA to the owner. Never request secrets or modify the source.

## Optional local tools`;
  if (Object.hasOwn(agentFolders, id)) {
    const preview = pkg.npmSpec
      ? `npx --ignore-scripts ${pkg.npmSpec} setup --agent ${id}`
      : `npx --ignore-scripts ./${pkg.filename} setup --agent ${id}`;
    const source = pkg.npmSpec
      ? "Use the pinned npm release."
      : `Download [EXA ${pkg.version}](./${pkg.filename}) relative to this document. Check SHA-256 before running it and stop on a mismatch.

    ${pkg.sha256}`;
    return `${start}

For persistent skills, use a trusted project folder and Node.js 24+. Ask before fetching or running code. ${source}

1. Preview the seven skills and references for \`${folder}/\` in this project with \`${preview}\`.
2. Show the workspace and proposed changes. Stop on conflicts. Only after the owner approves that plan, repeat the command with \`--approve HASH\` using its approval hash.
3. Repeat the preview and check for \`ready\`. Reload the agent’s skills if necessary. This installs instructions only. It grants no account access and requires no Docker.

Return to the export request. If a local parser is needed, see [CLI setup](./SETUP.md). Require separate approval for destination writes.\n`;
  }
  return `${start}

Only follow these steps if the task needs local EXA tools and I approve installation. Check for a working installation first. Use Node.js 24+ on macOS or Linux.

1. Fetch [EXA ${pkg.version}](./${pkg.filename}) relative to this document into a new empty local project. Verify SHA-256 before installation and stop on a mismatch.

   ${pkg.sha256}

2. Run \`npm init -y\` and \`npm install --ignore-scripts ./${pkg.filename}\`. Check \`./node_modules/.bin/exa skills\` and \`./node_modules/.bin/exa profiles\`.

3. ${install}

4. For isolated parsing, check local Docker. With approval for the parser image, run \`./node_modules/.bin/exa setup\` and \`./node_modules/.bin/exa doctor\`. If unavailable, continue planning and identify any unverified steps.

Return to the original request. Keep real data private and require separate approval for any destination write.\n`;
}
const preview = `import { prepareImport } from "@pascal-app/exa-tools";

async function preview() {
  const plan = await prepareImport({
    source: "demo.bank", target: "demo.ledger",
    format: "csv", profile: "bank-statement",
    body: "id,amount,currency,posted\\n001,5.00,USD,2026-01-15",
    expected: 1, strict: true
  });
  return plan.report.summary;
}`;
export const snippets = {
  vercel: `import { tool } from "ai";
import { z } from "zod";
${preview}

export const exaPreview = tool({
  description: "Preview the sample statement",
  inputSchema: z.object({}).strict(),
  execute: async () => preview()
});

console.log(await preview());`,
  langgraph: `import { entrypoint } from "@langchain/langgraph";
${preview}

const workflow = entrypoint("exa-preview", async () => preview());
console.log(await workflow.invoke({}));`,
  mcp: `{
  "mcpServers": {
    "exa": {
      "command": "node",
      "args": [
        "/absolute/project/node_modules/@pascal-app/exa-tools/dist/cli.js",
        "mcp",
        "/absolute/private/contacts.exa.json"
      ]
    }
  }
}`,
};
const guides = {
  vercel: [
    "Vercel AI SDK",
    "Install ai and zod in your EXA project. After Docker setup, run this file with Node.js 24+. Pass exaPreview to your agent as a tool.",
  ],
  langgraph: [
    "LangGraph",
    "Install @langchain/langgraph and @langchain/core in your EXA project. After Docker setup, run this file with Node.js 24+ to preview one transaction.",
  ],
  mcp: [
    "MCP over stdio",
    "Install EXA and create an archive first. Replace both absolute paths in this example for clients using mcpServers. The exa_report tool reads only that archive’s summary.",
  ],
};
function logo(id) {
  return `<svg width="26" height="26" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><use href="assets/agents.svg#${id}"></use></svg>`;
}
function copyButton(target, label, style = "") {
  return `<button class="take ${style}" data-take="${target}">${icon("copy", 16)}${icon("check", 16)}<span>${label}</span></button>`;
}
export function handoff(skill) {
  return `<div class="actions">
 ${copyButton("setup-text", "Copy agent prompt", "button primary")}
 <a class="button secondary" href="#examples">Build a plan ${icon("right", 17)}</a>
 </div>
 <div class="handoff">
 <button data-open="generic" aria-haspopup="dialog">Preview prompt ${icon("arrow", 14)}</button>
 ${copyButton("skill-text", "Copy SKILL.md")}
 <a href="#install">Install skills ${icon("down", 14)}</a>
 </div>
 <template id="setup-text" data-prompt>${escape(requestText())}</template>
 <template id="skill-text">${escape(skill)}</template>`;
}

export function promptBuilder(pkg) {
  const featured = ["codex", "claude", "gemini"].map((id) =>
    hosts.find((host) => host[0] === id),
  );
  return `<div id="install"><section id="start" class="setup wrap">
    <div class="setup-copy">
      <div class="tag">Get started</div>
      <h2>Just ask your agent.</h2>
      <p id="export-guide">Name the app you’re leaving and paste the prompt into your agent. You can plan the export before installing anything.</p>
      <p id="install-guide" hidden>Give your agent all seven EXA skills. Copy a setup request into chat or preview the changes yourself with npx. You decide what gets installed.</p>
      <a href="#agents" class="inline">See all agents and frameworks ${icon("up", 16)}</a>
    </div>
    <div class="composer">
      <div class="host-picker" role="group" aria-label="Choose your agent">
        ${featured.map(([id, label], i) => `<button type="button" data-host="${id}" aria-pressed="${!i}">${logo(id)}${label}</button>`).join("")}
      </div>
      <div id="export-request">
      <label for="service">Which app are you leaving?</label>
      <input id="service" type="text" autocomplete="off" maxlength="100" placeholder="e.g. HubSpot, Google Photos, Notion">
      <p id="request-preview"></p>
      <div class="composer-actions">${copyButton("request-preview", "Copy prompt", "button primary")}<span>Paste into <strong id="chat-name">Codex</strong></span></div>
      </div>
      <div id="install-panel" hidden data-spec="${escape(pkg.npmSpec || "")}" data-package="${escape(pkg.filename)}" data-hash="${pkg.sha256}">
        <p id="install-request"></p>
        <div class="composer-actions">${copyButton("install-request", "Copy setup prompt", "button primary")}<a id="setup-guide" href="SETUP.md">SETUP.md ${icon("arrow", 14)}</a></div>
        <h3>Preview in your terminal</h3>
        <div class="code"><code id="install-command"></code>${copy}</div>
        <p class="requirements">Node.js 24+ · Run in a trusted project. Review the file list before approving. No Docker needed.</p>
      </div>
      <a href="#install" class="inline" id="to-install">${icon("terminal", 16)} Set up skills with npx</a>
      <a href="#start" class="inline" id="to-export" hidden>${icon("right", 16)} Plan an export instead</a>
    </div>
  </section></div>`;
}
export function agents() {
  return `<section id="agents" aria-label="Choose an agent or framework">
 <div class="wrap agent-list">
 ${hosts.map(([id, label]) => `<button data-open="${id}" aria-haspopup="dialog" title="Use EXA with ${guides[id]?.[0] ?? label}">${logo(id)}<span>${label}</span></button>`).join("")}
 </div></section>
 <dialog id="agent-dialog" aria-labelledby="agent-title">
 <form method="dialog"><button aria-label="Close setup" autofocus>${icon("close", 22)}</button></form>
 <div class="tag" id="agent-kind">Agent setup</div>
 <h2 id="agent-title"></h2>
 <p id="agent-guide"></p>
 <div class="handoff-preview"><pre tabindex="0" id="agent-content"></pre></div>
 <div class="agent-actions">
 ${copyButton("agent-content", "Copy setup", "button primary")}
 <a id="agent-download" href="SETUP.md" class="button secondary" download>${icon("download", 16)}<span>SETUP.md</span></a>
 </div>
 <div class="agent-links"><a href="export-anything.html">Export skill ${icon("arrow", 15)}</a><a href="integration.html#agents" id="host-docs">Documentation ${icon("arrow", 14)}</a></div>
 </dialog>
 ${hosts
   .map((host) => {
     const [id, label, url, folder] = host;
     const [title, guide] = guides[id] ?? [
       `Use EXA with ${label}`,
       `Paste this into ${label}. Your agent will ask which account to export and where to keep the archive.`,
     ];
     return `<template id="agent-${id}" ${folder ? "data-prompt" : ""} data-title="${escape(title)}" data-guide="${escape(guide)}" data-docs="${url}" data-download="${agentFile(id)}">${escape(folder ? requestText(host) : snippets[id])}</template>`;
   })
   .join("")}`;
}
export function agentFile(id) {
  return snippets[id]
    ? "agents/" + id + (id === "mcp" ? ".json" : ".mts.txt")
    : "SETUP-" + id + ".md";
}
