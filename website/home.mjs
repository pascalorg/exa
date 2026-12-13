import { offboarding, plans } from "./offboarding.mjs";
import { agents, handoff, promptBuilder } from "./agents.mjs";
import { parse } from "csv-parse/sync";
import { tierProfile } from "./samples.mjs";
import { icon, escape, copy } from "./ui.mjs";
const procedures = {
  "export-anything": [
    "Export anything",
    "Inventory an account, recover missing files and check coverage.",
  ],
  "convert-data": [
    "Data conversion",
    "Identify a file format and build a custom mapping.",
  ],
  "convert-ledger": [
    "Banking & payments",
    "Reconcile transactions, currencies and refunds.",
  ],
  "convert-saas": [
    "CRM & hosting",
    "Check company links, deployment IDs and timestamps.",
  ],
  "convert-health": [
    "Health records",
    "Review FHIR measurements, units and timestamps.",
  ],
  "convert-social": [
    "Social archives",
    "Preserve conversations, recipients and media links.",
  ],
  "convert-bim": [
    "Architecture & BIM",
    "Check Revit schedule units and element identity.",
  ],
};
function instructions({ name, example, expected, mapping }) {
  const withTiers = name === tierProfile.name;
  const mapFile = mapping?.split("/").at(-1);
  const folder = "node_modules/@pascal-app/exa-tools/examples/conversion/";
  const format = example.endsWith(".csv") ? "csv" : "json";
  const command = mapping
    ? `npx --no-install exa-tools convert ${folder}${example} preview.json --profile ${folder}${mapFile} --strict --expect ${expected} --details`
    : "npx --no-install exa-tools demo " + name;
  const commands = [
    [
      "terminal",
      "Terminal",
      `npx --no-install exa-tools setup
npx --no-install exa-tools doctor
${command}`,
    ],
    [
      "agent",
      "AI agent",
      `Preview this EXA sample. If you need local tools, review ./SETUP.md with me before installing anything. Run npx --no-install exa-tools doctor first.

${command}

${withTiers ? "Check that both customer tiers and company links survive." : demos[name].prompt} Report any omitted fields. Use only sample data and stop at the preview.`,
    ],
    [
      "code",
      "TypeScript",
      `import { prepareImport } from "@pascal-app/exa-tools";
import { readFile } from "node:fs/promises";

const dir = "${folder}";
const plan = await prepareImport({
  source: "demo.input", target: "demo.app",
  body: await readFile(dir + "${example}", "utf8"),
  format: "${format}", expected: ${expected},
  profile: ${mapping ? `JSON.parse(await readFile(dir + "${mapFile}", "utf8")),\n  strict: true` : '"' + name + '"'}
});
console.log(plan.report.summary, plan.details.omitted);`,
    ],
  ];
  return `<div class="terminal" data-group data-instructions="${name}" ${name !== "hubspot-contacts" ? "hidden" : ""}>
    <div class="tabs">${commands.map(([i, label], n) => `<button data-tab="${i}" aria-pressed="${!n}">${icon(i)}${label}</button>`).join("")}${copy}</div>
    ${commands
      .map(
        ([i, , text], n) =>
          `<div data-pane="${i}" ${n ? "hidden" : ""}><pre tabindex="0" class="${i === "terminal" ? "commands" : i === "code" ? "typescript" : i}"><code>${
            i === "terminal"
              ? text
                  .split("\n")
                  .map((line) => `<span>${escape(line)}</span>`)
                  .join("\n")
              : escape(text)
          }</code></pre></div>`,
      )
      .join("")}
  </div>`;
}
function developerPreview(profiles) {
  return `<details class="dev-tools wrap" id="developer-preview">
    <summary>${icon("terminal", 18)} Developer examples <span>CLI &amp; TypeScript</span>${icon("plus", 18)}</summary>
    <div class="setup">
      <div class="setup-copy">
        <h2>Try a local conversion.</h2>
        <p>Preview the <a class="selected-file" href="#sample-hubspot-contacts">HubSpot</a> sample with synthetic data. For the terminal or SDK, <a class="install-link" href="docs.html#try-it">install EXA</a> first.</p>
        <p class="requirements">Node.js 24+ &nbsp;·&nbsp; Docker &nbsp;·&nbsp; macOS or Linux</p>
      </div>
      ${profiles.map((p) => instructions(p)).join("")}
      ${instructions(tierProfile)}
    </div>
  </details>`;
}
// Companies illustrate the category. Only the named file is used in the demo.
// Each mark has a preferred width so symbols and wordmarks share a visual weight.
const categories = [
  [
    "CRM",
    "hubspot-contacts",
    [
      ["salesforce", "Salesforce", 57],
      ["hubspot", "HubSpot", 76],
      ["dynamics365", "Microsoft Dynamics 365", 27],
      ["zoho", "Zoho", 57],
    ],
  ],
  [
    "Cloud",
    "vercel-deployments",
    [
      ["amazonaws", "Amazon Web Services", 48],
      ["microsoftazure", "Microsoft Azure", 32],
      ["googlecloud", "Google Cloud", 36],
      ["vercel", "Vercel", 77],
    ],
  ],
  [
    "Payment services",
    "stripe-charges",
    [
      ["paypal", "PayPal", 28],
      ["stripe", "Stripe", 62],
      ["square", "Square", 27],
      ["adyen", "Adyen", 60],
    ],
  ],
  [
    "Enterprise software",
    "warehouse-stock",
    [
      ["sap", "SAP", 49],
      ["oracle", "Oracle", 88],
      ["ibm", "IBM", 48],
      ["sage", "Sage", 40],
    ],
  ],
  [
    "Banking",
    "bank-statement",
    [
      ["chase", "Chase", 26],
      ["bankofamerica", "Bank of America", 40],
      ["wellsfargo", "Wells Fargo", 33],
      ["hsbc", "HSBC", 39],
      ["americanexpress", "American Express", 31],
    ],
  ],
  [
    "Design & BIM",
    "revit-schedule",
    [
      ["autodesk", "Autodesk", 34],
      ["sketchup", "SketchUp", 30],
      ["dassaultsystemes", "Dassault Systèmes", 40],
      ["archicad", "Archicad", 29],
      ["siemens", "Siemens", 71],
    ],
  ],
  [
    "Health & fitness",
    "fhir-observations",
    [
      ["apple", "Apple", 26],
      ["fitbit", "Fitbit", 31],
      ["googlefit", "Google Fit", 29],
      ["garmin", "Garmin", 59],
      ["samsung", "Samsung", 76],
    ],
  ],
  [
    "Social media",
    "activitystreams-notes",
    [
      ["facebook", "Facebook", 28],
      ["instagram", "Instagram", 27],
      ["linkedin", "LinkedIn", 27],
      ["x", "X", 26],
      ["tiktok", "TikTok", 26],
    ],
  ],
];
function mark([id, label, width]) {
  return `<span class="mark" data-company="${escape(label)}"><svg aria-hidden="true" width="${width}" height="40"><use href="assets/brands.svg#${id}"></use></svg></span>`;
}
const demos = {
  "warehouse-stock": {
    name: "Inventory CSV",
    prompt:
      "Check that SKU 000482 keeps both warehouses and explain why their quantities cannot be added without knowing the box size.",
    title: "One item code, two ways to count stock.",
    story:
      "The East warehouse has 24 boxes. West has 72 individual items. This custom mapping keeps the warehouse and unit with each quantity, along with the leading zeros in the item code.",
    row: (r) => [r.sku, r.warehouse, r.quantity + " " + r.unit],
  },
  "hubspot-contacts": {
    name: "HubSpot",
    prompt:
      "Check both company links for contact 10001 and explain how to keep custom_tier.",
    title: "Keep customer tiers when you switch CRMs.",
    story:
      "The default mapping keeps company links but skips both tiers. Turn on “Include customer tiers” to see the revised import.",
    row: (r, i, source) => [
      r.id,
      source.results[i].properties.custom_tier,
      r.tier,
    ],
  },
  "stripe-charges": {
    name: "Stripe",
    prompt:
      "Compare both 1299 amounts and check which charge had a partial refund.",
    title: "One amount, two currencies.",
    story:
      "Stripe records both charges as 1299. That’s ¥1,299 in Japan and $12.99 in the US. The $3 refund stays separate from the original charge.",
    row: (r, i, source) => [
      r.id,
      source[i].amount + " " + source[i].currency,
      r.amount +
        " " +
        r.currency +
        (r.refunded !== "0" ? " · " + r.refunded + " refunded" : ""),
    ],
  },
  "bank-statement": {
    name: "Bank CSV",
    prompt:
      "Check why the two café payments should stay separate and reconcile their amounts in cents.",
    title: "Two coffees. Two transactions.",
    story:
      "Same café, same day, same amount. The IDs keep both purchases on the ledger, leading zeros included. EXA converts dollars to cents.",
    row: (r, i, source) => [
      r.id,
      r.description + " · " + source[i].amount + " USD",
      r.amountMinor + " cents",
    ],
  },
  "vercel-deployments": {
    name: "Vercel",
    prompt:
      "Identify the ready production deployment and explain why the newer record has no URL.",
    title: "Which deployment actually went live?",
    story:
      "The newest build is still starting. Keep the production URL with the ready deployment and leave the unfinished build’s URL empty.",
    row: (r) => [r.id, r.state, r.url ?? "null"],
  },
  "revit-schedule": {
    name: "Revit schedule",
    prompt:
      "Verify all three lengths in metres and list which schedule columns need a separate mapping.",
    title: "Take a wall schedule from feet to metres.",
    story:
      "Match each wall by its element key and convert its length. The schedule leaves nine values in the source file. Model geometry stays in Revit.",
    row: (r, i, source) => [
      r.id,
      source[i].Length_ft + " ft",
      r.lengthMetres + " m",
    ],
  },
  "fhir-observations": {
    name: "FHIR observations",
    prompt:
      "Compare the UTC times and explain why both readings have the same local time.",
    title: "The clock read 1:30 twice.",
    story:
      "These readings were taken an hour apart when the clocks went back. EXA keeps each original offset and adds a UTC timestamp for sorting.",
    row: (r) => [r.id, r.effective.slice(11), r.effectiveUtc.slice(11)],
  },
  "activitystreams-notes": {
    name: "ActivityStreams",
    prompt:
      "Verify the reply points to the original post and identify any media that still needs to be archived.",
    title: "Keep the reply attached to the right post.",
    story:
      "These post IDs are too large for JavaScript to handle safely as numbers. EXA keeps the URLs as text so the reply still points to the original post.",
    row: (r) => [
      r.inReplyTo ? "Reply" : "Post",
      r.id.split("/").at(-1),
      r.inReplyTo?.split("/").at(-1) ?? "Thread start",
    ],
  },
};
function preview(name, profile, sample, demo) {
  const { example, summary, omitted } = sample;
  const source = profile.example.endsWith(".json")
    ? JSON.parse(profile.raw)
    : parse(profile.raw, { columns: true });
  const columns = {
    "warehouse-stock": ["Item code", "Warehouse", "Quantity & unit"],
    "hubspot-contacts": ["Contact ID", "custom_tier", "Output tier"],
    "stripe-charges": ["Charge ID", "Raw amount", "Converted charge"],
    "bank-statement": ["Transaction ID", "Statement", "Ledger amount"],
    "vercel-deployments": ["Deployment ID", "Build state", "URL"],
    "revit-schedule": ["Element key", "Schedule", "Converted length"],
    "fhir-observations": ["Reading", "Local time", "UTC"],
    "activitystreams-notes": ["Type", "Post ID", "Reply to"],
  };
  const rows = example.map((r, i) => demo.row(r, i, source));
  const panels = [
    ["preview", "Preview"],
    ["input", "Source", profile.raw],
    ["output", "Output", JSON.stringify(example, null, 2)],
    [
      "omitted",
      "Omitted (" + summary.omittedValues + ")",
      summary.omittedValues
        ? Object.entries(omitted)
            .map(([key, n]) => key + "  × " + n)
            .join("\n")
        : "All source fields are mapped.",
    ],
  ];
  return `<div class="result" data-sample="${name}" data-group>
    <div class="tabs">${panels.map(([id, label], n) => `<button data-tab="${id}" aria-pressed="${!n}">${label}</button>`).join("")}${copy}</div>
    <div data-pane="preview">
    <div class="records" tabindex="0"><table aria-label="${demo.name} sample conversion"><thead><tr>${columns[profile.name].map((label) => `<th>${label}</th>`).join("")}</tr></thead><tbody>
    ${rows.map((row) => `<tr>${row.map((value) => `<td>${value === undefined ? '<span class="warn">Omitted</span>' : escape(value)}</td>`).join("")}</tr>`).join("")}
    </tbody></table></div>
    <div class="counts"><span>${icon("check", 16)} ${summary.validRows} of ${summary.records} records valid</span><button class="${summary.omittedValues ? "warn" : ""}" data-omissions>${summary.omittedValues} values omitted ${icon("right", 14)}</button></div>
    </div>
    ${panels
      .slice(1)
      .map(
        ([id, , text]) =>
          `<div data-pane="${id}" hidden><pre tabindex="0"><code>${escape(text).replace(/&quot;.*?&quot;(:?)/g, (token, colon) => `<span class="${colon ? "key" : "value"}">${token}</span>`)}</code></pre></div>`,
      )
      .join("")}
   </div>
   <div class="links">
    <a class="inline" href="examples/conversion/${profile.example}" download>${icon("download", 16)}Source file</a>
    <a class="inline" href="samples/${name}.json" download>${icon("download", 16)}Converted JSON</a>
    ${profile.mapping ? `<a class="inline" href="${profile.mapping}" download>Mapping</a>` : ""}
    <a class="inline local" href="#developer-preview">Run locally ${icon("down", 15)}</a>
    <a class="inline" href="${profile.name === "hubspot-contacts" ? "conversion.html#try-the-two-contact-example" : profile.skill + ".html"}">Guide ${icon("arrow", 15)}</a>
   </div>`;
}
function examples(profiles, samples) {
  const buttons = [],
    views = [];
  for (const [category, name, brands] of categories) {
    const demo = demos[name];
    const active = buttons.length === 0;
    const profile = profiles.find((p) => p.name === name);
    buttons.push(
      `<button id="sample-${name}" data-tab="${name}" data-file="${demo.name}" aria-pressed="${active}" aria-label="${category}" aria-description="${brands.map(([, brand]) => brand).join(", ")}. Offboarding example for ${plans[name].source}.">
        <span class="category">${category}${icon("down", 16)}</span>
        <span class="marks">${brands.map(mark).join("")}</span>
      </button>`,
    );
    const crm = name === "hubspot-contacts";
    views.push(`<div data-pane="${name}" class="example" ${active ? "" : "hidden"}>
     ${offboarding(plans[name])}
     <details class="lab">
     <summary>${icon("terminal", 18)}Try a file conversion <span>${demo.name} · synthetic data</span>${icon("plus", 18)}</summary>
     <div class="file-heading"><span class="tag">${category}</span><span>/</span>${demo.name} sample<span>·</span>${profile.example}</div>
     <div class="story"><div><h2>${demo.title}</h2><p>${demo.story}</p></div>
      ${crm ? `<button class="toggle" role="switch" aria-checked="false"><span></span>Include customer tiers</button>` : ""}
     </div>
     <div class="mapping">${preview(name, profile, samples[name], demo)}</div>
     ${crm ? `<div class="mapping" hidden>${preview("crm-with-tier", { ...profile, mapping: tierProfile.mapping }, samples["crm-with-tier"], demo)}</div>` : ""}
    </details></div>`);
  }
  return `<section id="examples" aria-label="Account offboarding examples" data-group>
  <div class="selector"><div class="wrap"><div class="directory-head"><div class="tag">Build an offboarding plan</div><p>Choose a category. Logos show examples of services in each one.</p></div>
  <div class="choices">${buttons.join("")}</div></div></div>
  <div class="wrap views">${views.join("")}
  </div></section>`;
}
export function home(pkg, profiles, samples, skills, entry) {
  return `<div class="hero">
   <div class="wrap">
    <div class="intro">
     <a class="release" href="docs.html"><span>v${pkg.version}</span> Open source · MIT ${icon("chevron", 14)}</a>
     <h1>Export anything.<br>Import anywhere.</h1>
     <p>Leave without begging for your data. Ask Codex, Claude Code or Gemini CLI to help you take everything from account settings to <a href="#how">photos with no download button</a>.</p>
     ${handoff(entry)}
    </div>
    <div class="transfer" role="img" aria-label="A bright stream of data finds a path through three layers of glass mazes and emerges in ordered lines."><canvas width="1520" height="1200"></canvas><canvas width="1520" height="1200"></canvas></div>
   </div>
  </div>
  ${agents()}
  ${examples(profiles, samples)}
  <section id="how" class="section">
   <div class="wrap">
    <div class="tag">Offboarding tactics</div>
    <h2>No download button? Screenshot it.</h2>
    <p>Start with the original files and official APIs. When they leave things out, give your agent an authorized browser or device tool to recover what you can still see.</p>
    <div class="steps">
     <div><code>01 &nbsp; / &nbsp; Photos</code><h3>Save the shot.</h3><p>Open your own photo at its largest available size. Capture just the image, pair it with the caption and preserve album order. Label it as a screen copy. Resolution and camera metadata can be lost.</p><a href="#offboard-social" class="inline">Plan a social archive ${icon("right", 16)}</a></div>
     <div><code>02 &nbsp; / &nbsp; Text</code><h3>Copy the missing notes.</h3><p>The export has the deal, but the call notes only appear on screen. Copy the visible text and save it with the deal ID, author and timestamp so the next CRM can put it back in context.</p><a href="#offboard-hubspot" class="inline">Plan a CRM move ${icon("right", 16)}</a></div>
     <div><code>03 &nbsp; / &nbsp; Configuration</code><h3>Rebuild the rules.</h3><p>When a dashboard has no settings export, record each visible trigger, condition and action. Keep a checklist of rules to recreate and test before you switch off the old service.</p><a href="#offboard-aws" class="inline">Plan a cloud exit ${icon("right", 16)}</a></div>
    </div>
   </div>
  </section>
  ${promptBuilder(pkg)}
  ${developerPreview(profiles)}
  <section class="section" id="skills"><div class="wrap skills">
   <div><div class="tag">Agent skills</div><h2>Check your archive before you cancel.</h2><p>Use the seven EXA skills to compare counts, check relationships and flag missing files across collections. You handle sign-in and decide when to import.</p><a class="inline" href="#start">Use with your agent ${icon("up", 16)}</a><br><a class="inline" href="integration.html#agents">Connect an agent ${icon("right", 16)}</a></div>
   <div class="catalog">${skills.map(({ name }) => `<a href="${name}.html"><div><h3>${procedures[name][0]}</h3><p>${procedures[name][1]}</p></div>${icon("arrow", 20)}</a>`).join("")}</div>
  </div></section>`;
}
