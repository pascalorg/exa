import { strict as assert } from "node:assert";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { plans } from "./offboarding.mjs";
import { hosts, agentFile } from "./agents.mjs";
import { once } from "node:events";
import { readdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { profiles } from "../dist/index.js";

process.env.PORT = "0";
const { server } = await import("./serve.mjs");
if (!server.listening) await once(server, "listening");
const url = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 930 },
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (r) => {
    if (!r.ok()) errors.push(r.url());
  });
  await page.goto(url);
  assert.equal(await page.getAttribute("html", "data-theme"), "night");
  assert.ok(
    await page
      .locator(".transfer canvas")
      .first()
      .evaluate(
        (canvas) =>
          canvas.getContext("2d").getImageData(750, 604, 1, 1).data[0] > 160,
      ),
  );
  // In reduced motion the full route stays visible at the entry and
  // exit of each maze. Sample the bright core of each glass port.
  const gates = await page
    .locator(".transfer canvas")
    .last()
    .evaluate((canvas) => {
      const ctx = canvas.getContext("2d");
      return [
        [216, 307],
        [276, 335],
        [330, 328],
        [390, 251],
        [444, 244],
        [519, 306],
      ].map(([x, y]) => {
        const { data } = ctx.getImageData(2 * x - 5, 2 * y - 5, 10, 10);
        let bright = 0;
        for (let i = 0; i < data.length; i += 4)
          if (data[i] > 230 && data[i + 1] > 205 && data[i + 3] > 210) bright++;
        return bright;
      });
    });
  assert.ok(
    gates.every((count) => count > 26),
    "Missing maze gate: " + gates,
  );
  const copyText = async (selector) => {
    await page.click(selector);
    await page.waitForSelector(selector + ".done");
    return page.evaluate(() => navigator.clipboard.readText());
  };
  const setup = await copyText(".actions .take");
  assert.equal(
    await page
      .locator("header [download],a[href^=pascal-app-exa-tools]")
      .count(),
    0,
  );
  assert.ok(
    setup.includes(url + "/SKILL.md") && setup.includes(url + "/SETUP.md"),
  );
  assert.doesNotMatch(setup, /\.tgz|npm install|\{\{|attach the package/);
  assert.equal(
    await copyText(".handoff .take"),
    readFileSync("skills/export-anything/SKILL.md", "utf8"),
  );
  const pkg = readFileSync("website/dist/SETUP.md", "utf8").match(
    /\.\/(pascal-app-exa-tools-[\w.-]+\.tgz)/,
  )[1];
  const hash = createHash("sha256")
    .update(readFileSync("website/dist/" + pkg))
    .digest("hex");
  const md = await (await fetch(url + "/SETUP.md")).text();
  assert.ok(md.includes(hash) && md.includes("./SKILL.md"));
  const pack = readdirSync("website/dist").find(
    (file) => file.startsWith("exa-skills-") && file.endsWith(".tgz"),
  );
  const manual = await (await fetch(url + "/docs.html")).text();
  assert.ok(
    manual.includes(
      (await page.getAttribute("#install-panel", "data-spec")) || pkg,
    ) && manual.includes(pack),
  );
  const files = execFileSync("tar", ["-tzf", "website/dist/" + pack], {
    encoding: "utf8",
  })
    .trim()
    .split("\n");
  assert.equal(files.filter((f) => f.endsWith("/SKILL.md")).length, 7);
  assert.ok(files.includes("skills/convert-bim/references/revit-ifc.md"));
  for (const file of files) {
    assert.match(file, /^skills\/[a-z-]+\/(SKILL|references\/[a-z-]+)\.md$/);
    assert.deepEqual(
      readFileSync(file),
      execFileSync("tar", ["-xOzf", "website/dist/" + pack, file]),
    );
  }
  const spec = await page.getAttribute("#install-panel", "data-spec");
  const entries = page.locator(".agent-list button");
  assert.equal(await entries.count(), hosts.length);
  for (const [id, name, , folder] of hosts) {
    await page.click('.agent-list [data-open="' + id + '"]');
    const preview = await page.textContent("#agent-content");
    assert.equal(await copyText(".agent-actions .take"), preview);
    assert.equal(
      await page.getAttribute("#agent-download", "href"),
      agentFile(id),
    );
    if (folder) {
      assert.ok(
        preview.includes(url + "/SKILL.md") &&
          preview.includes(url + "/" + agentFile(id)),
        name,
      );
      assert.doesNotMatch(preview, /\.tgz|npm install|\{\{/);
      const install = await (await fetch(url + "/" + agentFile(id))).text();
      assert.ok(
        install.includes(folder + "/") &&
          (spec && ["codex", "claude", "gemini"].includes(id)
            ? install.includes(spec + " setup --agent " + id)
            : install.includes(hash) && install.includes("./" + pkg)),
        name,
      );
    } else
      assert.equal(
        preview,
        readFileSync("website/dist/" + agentFile(id), "utf8"),
      );
    await page.keyboard.press("Escape");
    assert.equal(await page.isVisible("dialog"), false);
  }
  await page.click("[data-open=generic]");
  assert.equal(await page.textContent("#agent-content"), setup);
  await page.click("dialog form button");
  const kb = await (await fetch(url + "/knowledge.json")).json();
  assert.ok(kb.notes.length >= 30);
  assert.ok(kb.notes.every((n) => n.problem && Array.isArray(n.references)));
  assert.ok(
    kb.notes
      .find((n) => n.html === "note-hubspot-associations.html")
      .references.includes(
        "https://knowledge.hubspot.com/import-and-export/export-records",
      ),
  );
  for (const file of [
    kb.guide,
    kb.template,
    ...kb.notes.map((n) => n.markdown),
  ])
    assert.equal((await fetch(url + "/" + file)).status, 200);
  await page.click('.handoff a[href="#install"]');
  assert.ok(page.url().endsWith("#install"));
  await page.waitForSelector("#install-panel");
  assert.equal(await page.isVisible("#service"), false);
  for (const id of ["codex", "claude", "gemini"]) {
    await page.click('[data-host="' + id + '"]');
    const setupRequest = await copyText("#install-panel .take");
    assert.equal(setupRequest, await page.textContent("#install-request"));
    assert.ok(
      setupRequest.includes(
        spec ? spec + " setup --agent " + id : url + "/" + agentFile(id),
      ),
    );
    assert.equal(
      await page.getAttribute("#setup-guide", "href"),
      url + "/" + agentFile(id),
    );
    const command = await copyText("#install-panel .copy");
    const source =
      spec || "'" + url + "/" + pkg + "?build=" + hash.slice(0, 16) + "'";
    assert.equal(
      command,
      "npx --ignore-scripts " + source + " setup --agent " + id,
    );
  }
  await page.getByRole("link", { name: "Get started", exact: true }).click();
  assert.ok(page.url().endsWith("#start"));
  await page.fill("#service", "Google Photos");
  for (const id of ["codex", "claude", "gemini"]) {
    await page.click('[data-host="' + id + '"]');
    const request = await copyText("#export-request .take");
    assert.equal(request, await page.textContent("#request-preview"));
    assert.ok(
      request.includes("from Google Photos") &&
        request.includes(url + "/" + agentFile(id)),
    );
    assert.doesNotMatch(request, /\.tgz|npm install|\{\{/);
  }
  assert.equal(
    await page.locator("#developer-preview").evaluate((el) => el.open),
    false,
  );
  await page.click("#developer-preview summary");
  const mapping = page.locator(".mapping:visible");
  const categories = page.locator(".choices button");
  assert.equal(await categories.count(), 8);
  const marks = page.locator(".choices .mark use");
  assert.equal(await marks.count(), 36);
  const symbols = await marks.evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("href")),
  );
  assert.equal(new Set(symbols).size, 36);
  await page.waitForFunction(() =>
    [...document.querySelectorAll(".mark use")].every(
      (el) => el.getBBox().width > 0,
    ),
  );
  const active = page.locator(".example:visible");
  const scope = active.locator(".scope");
  const openLab = async () => {
    if (!(await active.locator(".lab").evaluate((el) => el.open))) {
      await active.locator(".lab summary").click();
    }
  };
  const llms = await (await fetch(url + "/llms.txt")).text();
  for (const [name, plan] of Object.entries(plans)) {
    await page.click(".choices [data-tab=" + name + "]");
    assert.ok(page.url().endsWith("#offboard-" + plan.id));
    assert.equal(
      await scope.locator("input:checked").count(),
      plan.groups.length,
    );
    assert.equal(await mapping.count(), 0);
    const path = "plans/" + plan.id + ".md";
    assert.ok(llms.includes("(" + path + ")"));
    const text = await (await fetch(url + "/" + path)).text();
    assert.equal(
      await copyText(".example:not([hidden]) .plan-actions .take"),
      text
        .replaceAll("../SKILL.md", url + "/SKILL.md")
        .replaceAll("../SETUP.md", url + "/SETUP.md"),
    );
    assert.ok(text.includes(plan.test));
    assert.doesNotMatch(text, /\{\{/);
  }
  const photos = scope.getByText("Albums & photos", { exact: true });
  await photos.click();
  const reduced = await copyText(".example:not([hidden]) .plan-actions .take");
  assert.ok(
    !reduced.includes("Albums & photos") &&
      !reduced.includes("Open an album offline"),
  );
  assert.ok(reduced.includes("partial account export"));
  await active.getByText("Preview plan").click();
  assert.equal(await page.textContent("#agent-content"), reduced);
  const fileEvent = page.waitForEvent("download");
  await page.click("#agent-download");
  const planFile = await fileEvent;
  assert.equal(planFile.suggestedFilename(), "social.md");
  assert.equal(readFileSync(await planFile.path(), "utf8"), reduced);
  await page.keyboard.press("Escape");
  for (const input of await scope.locator("input").all()) await input.uncheck();
  assert.ok(await active.locator(".plan-actions .take").isDisabled());
  await scope.getByText("Reset").click();
  assert.match(
    await copyText(".example:not([hidden]) .plan-actions .take"),
    /screenshot only my visible photo/,
  );
  const enterprise = page.getByRole("button", {
    name: "Enterprise software",
    exact: true,
  });
  await enterprise.locator('[data-company="Oracle"]').click();
  assert.equal(await enterprise.getAttribute("aria-pressed"), "true");
  assert.equal(await page.textContent(".selected-file"), "Inventory CSV");
  await openLab();
  assert.deepEqual(await mapping.locator("td:first-child").allTextContents(), [
    "000482",
    "000482",
    "000705",
  ]);
  assert.deepEqual(await mapping.locator("td:last-child").allTextContents(), [
    "24 box",
    "72 each",
    "10.50 kg",
  ]);
  assert.match(
    await page.locator(".terminal:visible .commands").textContent(),
    /inventory-map.json --strict --expect 3/,
  );
  await page.getByRole("button", { name: "CRM", exact: true }).click();
  await openLab();
  assert.equal(await mapping.locator("td.warn,td .warn").count(), 2);
  await mapping.locator("[data-omissions]").click();
  assert.match(
    await mapping.locator("pre:visible").textContent(),
    /custom_tier +× 2/,
  );
  await page.getByRole("switch").click();
  assert.equal(
    await mapping
      .locator("[data-omissions]")
      .textContent()
      .then((t) => t.trim()),
    "0 values omitted",
  );
  assert.deepEqual(await mapping.locator("td:last-child").allTextContents(), [
    "partner",
    "standard",
  ]);
  assert.equal(
    await page.locator(".terminal:visible").getAttribute("data-instructions"),
    "crm-with-tier",
  );
  const customPath = await mapping
    .getByText("Converted JSON")
    .getAttribute("href");
  assert.deepEqual(
    (await (await fetch(url + "/" + customPath)).json()).map((r) => r.tier),
    ["partner", "standard"],
  );
  await page.getByRole("switch").click();
  for (const tab of ["terminal", "agent", "code"]) {
    await page.click(".terminal:visible [data-tab=" + tab + "]");
    const expected = await page
      .locator(".terminal [data-pane]:visible code")
      .textContent();
    await page.click(".terminal:visible .copy");
    await page.waitForSelector(".terminal .done");
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      expected,
    );
  }
  for (const { name, expected } of profiles()) {
    await page.click(".choices [data-tab=" + name + "]");
    assert.ok(page.url().endsWith("#offboard-" + plans[name].id));
    await openLab();
    const selected = page.locator(".choices [aria-pressed=true]");
    assert.equal(
      await page.textContent(".selected-file"),
      await selected.getAttribute("data-file"),
    );
    assert.notEqual(
      await page.textContent(".selected-file"),
      await selected.getAttribute("aria-label"),
    );
    assert.equal(await mapping.locator("tbody tr").count(), expected);
    assert.equal(
      await page.locator(".terminal:visible").getAttribute("data-instructions"),
      name,
    );
    assert.ok(
      (
        await page.locator(".terminal:visible .commands").textContent()
      ).endsWith("npx --no-install exa-tools demo " + name),
    );
    for (const pane of ["input", "omitted", "output"]) {
      await page.click(".mapping:visible [data-tab=" + pane + "]");
      const pre = page.locator(".mapping:visible [data-pane=" + pane + "] pre");
      assert.ok(await pre.isVisible());
      if (pane === "output")
        assert.equal(JSON.parse(await pre.textContent()).length, expected);
    }
  }
  await page.click("#theme");
  await page.reload();
  assert.equal(await page.getAttribute("html", "data-theme"), "day");
  assert.equal(
    await active.locator(".exit-plan").getAttribute("id"),
    page.url().split("#")[1],
  );
  await page.click("#theme");
  await openLab();
  for (const selector of [
    "footer [download]",
    ".mapping:visible a[download]:nth-child(2)",
  ]) {
    const link = page.locator(selector).first();
    const dl = page.waitForEvent("download");
    await link.click();
    const file = await dl;
    assert.deepEqual(
      readFileSync(await file.path()),
      readFileSync("website/dist/" + (await link.getAttribute("href"))),
    );
  }
  const github = page.locator("header").getByRole("link", { name: "GitHub" });
  assert.equal(
    await github.getAttribute("href"),
    "https://github.com/pascalorg/exa",
  );
  for (const width of [320, 375, 430, 650, 801, 940, 961, 1024, 1280, 1536, 1920]) {
    await page.setViewportSize({ width, height: 850 });
    assert.ok(await github.isVisible(), "GitHub link at " + width);
    assert.equal(await github.locator("span").isVisible(), width > 580);
    assert.ok(
      await github.locator("use").evaluate((mark) => mark.getBBox().width > 0),
      "GitHub mark at " + width,
    );
    assert.ok(
      await entries.evaluateAll((buttons) =>
        buttons.every(
          (btn) =>
            btn.scrollWidth <= btn.clientWidth &&
            btn.querySelector("svg use").getBBox().width > 0,
        ),
      ),
      "agent layout at " + width,
    );
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
      "overflow at " + width,
    );
    assert.ok(
      await categories.evaluateAll((nodes) =>
        nodes.every(
          (el) =>
            el.scrollWidth <= el.clientWidth &&
            el.querySelectorAll(".mark").length >= 4 &&
            [...el.querySelectorAll(".mark svg")].every(
              (mark) => mark.getBoundingClientRect().width >= 12,
            ),
        ),
      ),
      "clipped logos at " + width,
    );
  }
  await page.setViewportSize({ width: 375, height: 800 });
  await page.click("[data-open=opencode]");
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await page.keyboard.press("Escape");
  await page.goto(url + "/index.html#install");
  await page.waitForSelector("#install-panel");
  assert.ok(
    await page
      .locator(".host-picker")
      .evaluate((el) => el.getBoundingClientRect().top >= 0),
    "direct install link must keep agent picker visible",
  );
  await page.goto(url + "/index.html?token=omit-me#start");
  const cleanPrompt = await copyText("#export-request .take");
  assert.doesNotMatch(cleanPrompt, /omit-me|#start/);
  await page.click("#to-install");
  assert.doesNotMatch(
    await copyText("#install-panel .copy"),
    /omit-me|#install/,
  );
  await page.click("#to-export");
  await page.waitForSelector("#service");
  await page.goto(url + "/index.html#sample-bank-statement");
  assert.equal(await mapping.locator("tbody tr").count(), 4);
  await page.click(".choices [data-tab=activitystreams-notes]");
  await openLab();
  await mapping.getByText("Run locally").click();
  assert.ok(
    (await page.locator(".terminal:visible .commands").textContent()).includes(
      "activitystreams-notes",
    ),
  );
  await page.evaluate(() => scrollTo(0, 0));
  await page.click(".menu");
  assert.ok(await page.locator("nav a:focus").count());
  await page.keyboard.press("Escape");
  assert.ok(!(await page.isVisible("#main-nav")));
  await page.click(".menu");
  await page.click("nav a[href='docs.html']");
  await page.click(".doc-menu summary");
  await page.click(".doc-menu .contribute-link");
  assert.ok(page.url().endsWith("contribute.html"));
  await page.click(".guide-map a:nth-of-type(2)");
  assert.ok(page.url().endsWith("#improve-an-agent-skill"));
  await page.click(".doc-menu summary");
  await page.click(".doc-menu a[href='integration.html']");
  assert.equal(await page.textContent("h1"), "Integration guide");
  assert.equal(await page.locator(".guide-map a").count(), 3);
  await page.click(".guide-map a:last-child");
  assert.ok(page.url().endsWith("#import-behind-a-user-action"));
  await page.click(".doc-menu summary");
  await page.click(".doc-menu .tip-link");
  assert.ok(page.url().endsWith("#share-tip"));
  const prompt = await copyText(".invite .take");
  assert.equal(prompt, await page.textContent("#draft-prompt"));
  assert.ok(prompt.startsWith(kb.draftPrompt));
  assert.ok(prompt.includes(url + "/knowledge.json"));
  assert.ok(prompt.includes(url + "/" + kb.template));
  await page.click(".invite a");
  assert.ok(page.url().endsWith("contribute.html"));
  if (!kb.issue) {
    const templateDownload = page.waitForEvent("download");
    await page.click(".invite a[download]");
    assert.equal(
      readFileSync(await (await templateDownload).path(), "utf8"),
      readFileSync(kb.template, "utf8"),
    );
  }
  await page.goto(url + "/knowledge.html");
  const filter = page.getByRole("searchbox", { name: "Search field notes" });
  const matches = page.locator("article li a[data-terms]:visible");
  assert.equal(await matches.count(), kb.notes.length);
  await filter.fill("HUBSPOT 1,000");
  assert.equal(await matches.count(), 1);
  assert.equal(
    await matches.first().getAttribute("href"),
    "note-hubspot-associations.html",
  );
  await filter.fill("unmatched-query-9999");
  assert.equal(await matches.count(), 0);
  await filter.fill("");
  assert.equal(await matches.count(), kb.notes.length);
  const targets = new Map(),
    links = new Set();
  for (const file of readdirSync("website/dist").filter((f) =>
    f.endsWith(".html"),
  )) {
    await page.goto(url + "/" + file);
    if (file !== "index.html") {
      assert.equal(
        await page
          .locator('.doc-actions .contribute-link[href="contribute.html"]')
          .count(),
        2,
        file,
      );
      assert.equal(await page.locator(".invite .take").count(), 1, file);
      assert.ok(await page.locator(".invite .guide-art").isVisible(), file);
    }
    const result = await page.evaluate(() => ({
      ids: [...document.querySelectorAll("[id]")].map((el) => el.id),
      links: [...document.links].map((a) => a.href),
      overflow: document.documentElement.scrollWidth > innerWidth,
      headings: document.querySelectorAll("h1").length,
    }));
    assert.equal(result.overflow, false, "mobile overflow in " + file);
    assert.equal(result.headings, 1, file + " main headings");
    targets.set("/" + file, result.ids);
    for (const item of result.links)
      if (new URL(item).origin === url) links.add(item);
  }
  for (const address of links) {
    const { pathname, hash } = new URL(address);
    if (hash)
      assert.ok(targets.get(pathname)?.includes(hash.slice(1)), address);
    if (!targets.has(pathname))
      assert.equal((await fetch(address)).status, 200, address);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Passed",
    targets.size,
    "pages,",
    links.size,
    "local destinations, mobile navigation, layouts, demos, downloads, clipboard and theme",
  );
} finally {
  await browser?.close();
  server.close();
}
