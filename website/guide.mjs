import { escape, icon } from "./ui.mjs";

// Each illustration doubles as navigation to a step in the guide.
const routes = {
  "docs.html": [
    ["apps", "Ask your agent", "index.html#start"],
    ["layers", "Collect files", "accounts.html#other-apps"],
    ["check", "Check coverage", "export-anything.html#offboard-an-account"],
  ],
  "accounts.html": [
    ["apps", "Connect a source", "#other-apps"],
    ["lock", "Verify access", "#browser-verification-and-retry"],
    ["layers", "Resume the job", "#recovery-and-production-responsibilities"],
  ],
  "integration.html": [
    ["apps", "Read a source", "#a-source-you-can-replace"],
    ["layers", "Save an archive", "#preservation-and-replay"],
    ["check", "Approve import", "#import-behind-a-user-action"],
  ],
  "conversion.html": [
    ["file", "Pick a profile", "#pick-a-starting-point"],
    ["layers", "Review fields", "#read-the-preview"],
    ["check", "Fix omissions", "#add-a-mapping"],
  ],
  "export-anything.html": [
    ["apps", "Scope the account", "#offboard-an-account"],
    ["layers", "Run jobs", "#connected-jobs"],
    ["check", "Check files", "#files-and-reports"],
  ],
  "knowledge.html": [
    ["book", "Find a note", "#field-notes"],
    ["layers", "Pick a tool", "#choose-a-tool"],
    ["file", "Add a method", "contribute.html"],
  ],
  "contribute.html": [
    ["book", "Share a tip", "#send-a-tested-field-note"],
    ["layers", "Improve a skill", "#improve-an-agent-skill"],
    ["file", "Add a profile", "#add-a-conversion-profile"],
  ],
};
const art = {
  apps: `<g transform="matrix(.88 -.46 0 1 26 37)">
    <rect x="14" y="7" width="66" height="44" rx="4"/>
    <rect width="66" height="44" rx="4"/><path d="M0 12H66M7 6h1m5 0h1M7 21h16v16H7zM30 21h27m-27 7h18m-18 7h22"/>
  </g>`,
  layers:
    [22, 11, 0]
      .map(
        (
          y,
        ) => `<path transform="translate(0 ${y})" d="M18 33 64 9l46 24v5L64 62 18 38ZM18 33l46 24 46-24M64 57v5"/>
  `,
      )
      .join("") +
    '<path d="M42 35l22-12 22 12-22 11z M54 29l21 11M54 41l21-12"/>',
  file: `<g transform="matrix(.94 -.42 0 1 35 30)">
    <path d="M6 6h38l14 14v43H6z"/><path d="M0 0h38l14 14v43H0zM38 0v14h14M10 15h15m-15 10h32M10 34h28M10 43h18"/>
  </g>`,
  lock: `<path d="M39 48V31C39 1 80 1 80 31V48H72V31C72 12 47 12 47 31V48Z"/>
    <path d="M31 45 80 23 96 31V65L47 87 31 79Z M31 45l16 8 49-22M47 53v34"/>
    <path d="M73 61v7m0-7a4 5 0 1 0-1 0Z"/>`,
  check: `<path d="M22 31 64 9l42 22v33L64 86 22 64zM22 31l42 22 42-22M64 53v33M41 21l42 22v11l6-3V40L47 18Z"/>
    <path class="diagram-tick" d="M33 48l7 11 13-10"/>`,
  book: `<path d="M11 45 51 21l65 25v8L75 80 11 54Z M11 45l64 27 41-26M75 72v8"/>
    <path d="M11 40 51 15q17 0 33 17 10-5 32 8L75 66Q55 53 44 57 31 43 11 40ZM44 57l40-25M31 36l22-14M42 42l22-14M65 51l22-14M76 55l22-14"/>`,
};
function drawing(name) {
  return `<svg aria-hidden="true" class="guide-art" viewBox="0 0 128 96" fill="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6">
    <path class="diagram-grid" d="M5 64 64 34l59 30-59 30ZM5 52l59 30 59-30M5 40l59 30 59-30M64 6v88"/>
    <g class="diagram-object">${art[name]}</g></svg>`;
}

export function guideMap(file) {
  const route = routes[file];
  if (!route) return "";
  return `<div class="guide-map" role="navigation" aria-label="Guide steps">${route.map(([id, label, href]) => `<a href="${href}">${drawing(id)}<span>${label}</span></a>`).join(icon("right", 20))}</div>`;
}

export function invite(file, issue, prompt) {
  const writing = file === "contribute.html" || file === "note-template.html";
  const target = writing
    ? issue || "docs/knowledge/TEMPLATE.md"
    : "contribute.html";
  const label = writing
    ? issue
      ? "Suggest a tip on GitHub"
      : "Get the template"
    : "Contribute a tip";
  return `<section class="invite" id="share-tip" aria-label="Contribute to EXA">
    <div class="invite-intro">${drawing("book")}<div>
      <h2>Found a better way out?</h2>
      <p>Share a tool, a workaround or a check that caught missing data. Use invented examples and review the draft before sharing.</p>
    </div></div>
    <div class="invite-buttons">
      <a class="button primary" href="${target}" ${target.endsWith(".md") ? "download" : ""}>${label} ${icon(target.endsWith(".md") ? "download" : "right", 16)}</a>
      <button class="take button secondary" data-take="draft-prompt">${icon("copy", 16)}${icon("check", 16)}<span>Copy agent prompt</span></button>
    </div>
    <details><summary>Read the prompt</summary><pre tabindex="0"><code id="draft-prompt">${escape(prompt)}</code></pre></details>
  </section>`;
}
