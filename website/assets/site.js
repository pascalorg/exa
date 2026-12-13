const $ = (sel, parent = document) => parent.querySelector(sel);
const root = document.documentElement;
const theme = $("#theme");
function themeLabel() {
  const label =
    root.dataset.theme === "night" ? "Switch to day" : "Switch to night";
  theme.setAttribute("aria-label", label);
  theme.title = label;
}
themeLabel();
theme.onclick = () => {
  root.dataset.theme = root.dataset.theme === "night" ? "day" : "night";
  themeLabel();
  try {
    localStorage.setItem("exa-theme", root.dataset.theme);
  } catch {}
};
const menu = $(".menu"),
  nav = $("#main-nav");
function toggleMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  nav.classList.toggle("open", open);
  if (open) $("a", nav).focus({ preventScroll: true });
}
menu.onclick = () => toggleMenu(!nav.classList.contains("open"));
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener("focusin", (event) => {
  if (!nav.contains(event.target) && !menu.contains(event.target))
    toggleMenu(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});
for (const tab of document.querySelectorAll("[data-tab]")) {
  tab.onclick = () => {
    const group = tab.closest("[data-group]");
    for (const el of group.querySelectorAll("[data-pane],[data-tab],.copy")) {
      if (el.closest("[data-group]") !== group) continue;
      if (el.hasAttribute("data-pane"))
        el.hidden = el.dataset.pane !== tab.dataset.tab;
      if (el.hasAttribute("data-tab"))
        el.setAttribute("aria-pressed", String(el === tab));
      if (el.matches(".copy")) reset(el);
    }
  };
}
const timers = new WeakMap();
function reset(btn) {
  clearTimeout(timers.get(btn));
  btn.classList.remove("done");
  $("span", btn).textContent = "Copy";
  btn.setAttribute("aria-label", "Copy to clipboard");
}
for (const btn of document.querySelectorAll(".copy")) {
  btn.onclick = async () => {
    const group = btn.closest("[data-group]");
    const code = group
      ? $(":scope > [data-pane]:not([hidden]) code", group)
      : $("code", btn.parentElement);
    reset(btn);
    let label;
    try {
      await navigator.clipboard.writeText(code.textContent);
      label = "Copied";
      btn.classList.add("done");
    } catch {
      const range = document.createRange();
      range.selectNodeContents(code);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      label = "Selected";
    }
    $("#message").textContent = label;
    $("span", btn).textContent = label;
    btn.setAttribute("aria-label", label);
    timers.set(
      btn,
      setTimeout(() => reset(btn), 1900),
    );
  };
}
for (const btn of document.querySelectorAll("[data-omissions]")) {
  btn.onclick = () => {
    const tab = $('[data-tab="omitted"]', btn.closest(".result"));
    tab.click();
    tab.focus({ preventScroll: true });
  };
}
const toggle = $(".toggle");
if (toggle)
  toggle.onclick = () => {
    const include = toggle.getAttribute("aria-checked") !== "true";
    toggle.setAttribute("aria-checked", String(include));
    const [standard, custom] = toggle
      .closest(".example")
      .querySelectorAll(".mapping");
    standard.hidden = include;
    custom.hidden = !include;
    $('[data-tab="preview"]', include ? custom : standard).click();
    $("#message").textContent = include
      ? "Both tiers included. Zero values omitted."
      : "Standard mapping. Two tier values omitted.";
  };
const choices = $(".choices");
if (choices) {
  function updateSetup() {
    const chosen = $(".example:not([hidden]) .mapping:not([hidden]) .result")
      .dataset.sample;
    for (const terminal of document.querySelectorAll("[data-instructions]"))
      terminal.hidden = terminal.dataset.instructions !== chosen;
    const selection = $('[aria-pressed="true"]', choices);
    $(".selected-file").href = "#" + selection.id;
    $(".selected-file").textContent =
      chosen === "crm-with-tier"
        ? "HubSpot (with tiers)"
        : selection.dataset.file;
  }
  toggle.addEventListener("click", updateSetup);
  choices.addEventListener("click", (event) => {
    const tab = event.target.closest("button");
    if (!tab) return;
    updateSetup();
    const plan = $(".example:not([hidden]) .exit-plan");
    history.replaceState(null, "", "#" + plan.id);
    $(".views").scrollIntoView({ block: "start" });
  });
  function selectLinkedSample() {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.matches("#start, #install")) {
      const install = target.id === "install";
      for (const el of document.querySelectorAll(
        "#export-request, #export-guide, #to-install",
      ))
        el.hidden = install;
      for (const el of document.querySelectorAll(
        "#install-panel, #install-guide, #to-export",
      ))
        el.hidden = !install;
      $("#start").scrollIntoView({ block: "start" });
    } else if (target?.matches("#developer-preview")) {
      target.open = true;
      target.scrollIntoView({ block: "start" });
    } else if (target?.matches(".exit-plan")) {
      const name = target.closest(".example").dataset.pane;
      $(`[data-tab="${name}"]`, choices).click();
    } else if (target && choices.contains(target)) {
      // Existing links from guides still open the original conversion.
      target.click();
      const lab = $(".example:not([hidden]) .lab");
      lab.open = true;
      history.replaceState(null, "", "#" + target.id);
      lab.scrollIntoView({ block: "start" });
    }
  }
  for (const link of document.querySelectorAll(".local"))
    link.addEventListener("click", () => {
      $("#developer-preview").open = true;
    });
  selectLinkedSample();
  window.addEventListener("hashchange", selectLinkedSample);
}

const dialog = $("#agent-dialog");
function wireCopyButtons(getText, fallback) {
  for (const btn of document.querySelectorAll("[data-take]")) {
    btn.onclick = async () => {
      const source = $("#" + btn.dataset.take);
      const label = $("span", btn);
      if (btn.classList.contains("done")) return;
      const original = label.textContent;
      try {
        await navigator.clipboard.writeText(getText(source));
        btn.classList.add("done");
        label.textContent = "Copied";
        $("#message").textContent = "Copied to clipboard";
        timers.set(
          btn,
          setTimeout(() => {
            btn.classList.remove("done");
            label.textContent = original;
          }, 1800),
        );
      } catch {
        fallback(source);
      }
    };
  }
}
if (dialog) {
  const content = $("#agent-content");
  const take = $("[data-take]", dialog);
  const download = $("#agent-download");
  // Resolve EXA resources next to this page, including subdirectory deployments.
  // Never forward query strings, fragments or URL credentials into a prompt.
  const directory = new URL(".", location.href);
  directory.username = directory.password = "";
  for (const plan of document.querySelectorAll(".exit-plan")) {
    const inputs = [...plan.querySelectorAll("input")];
    const reset = $(".scope-head button", plan);
    const takePlan = $("[data-take]", plan);
    function update() {
      const count = inputs.filter((input) => input.checked).length;
      $("output", plan).textContent =
        count + " of " + inputs.length + " selected";
      reset.disabled = count === inputs.length;
      takePlan.disabled = $("[data-open]", plan).disabled = count === 0;
      clearTimeout(timers.get(takePlan));
      takePlan.classList.remove("done");
      $("span", takePlan).textContent = "Copy agent plan";
    }
    reset.onclick = () => {
      for (const input of inputs) input.checked = true;
      update();
    };
    plan.addEventListener("change", update);
    update();
  }
  function withLinks(text) {
    return text.replace(
      /\.\/(SKILL|SETUP(?:-[a-z]+)?)\.md/g,
      (_, file) => new URL(file + ".md", directory).href,
    );
  }
  function setupText(source, service = "") {
    if (!source.content) return source.textContent;
    const plan = source.closest(".exit-plan");
    if (plan) {
      const selected = [...plan.querySelectorAll("input:checked")];
      const check = $("input:not(:checked)", plan)
        ? "Report this as a partial account export. Do not collect anything outside the selected groups."
        : source.dataset.check;
      const path = new URL(source.dataset.download, directory);
      return source.content.textContent
        .replace(
          /\.\.\/(SKILL|SETUP)\.md/g,
          (reference) => new URL(reference, path).href,
        )
        .replace("{{check}}", () => check)
        .replace("{{scope}}", () =>
          selected.map((input) => input.value).join("\n"),
        );
    }
    if (!source.hasAttribute("data-prompt")) return source.content.textContent;
    return withLinks(source.content.textContent).replace("{{service}}", () =>
      service ? " from " + service : "",
    );
  }
  for (const code of document.querySelectorAll(".terminal .agent code"))
    code.textContent = withLinks(code.textContent);
  const service = $("#service");
  const prompt = $("#request-preview");
  const copyPrompt = $("#export-request .take");
  const install = $("#install-panel");
  const copySetup = $(".take", install);
  const { spec, package: filename, hash } = install.dataset;
  const asset = new URL(filename, directory);
  // Vary the npx cache key between local builds of the same version.
  asset.searchParams.set("build", hash.slice(0, 16));
  const source = spec || "'" + asset.href.replaceAll("'", "%27") + "'";
  const installRequest = $("#install-request");
  function updateRequest() {
    const selected = $('.host-picker [aria-pressed="true"]');
    prompt.textContent = setupText(
      $("#agent-" + selected.dataset.host),
      service.value.trim(),
    );
    $("#chat-name").textContent = selected.textContent;
    const id = selected.dataset.host;
    const guide = new URL($("#agent-" + id).dataset.download, directory).href;
    $("#setup-guide").href = guide;
    $("#install-command").textContent =
      "npx --ignore-scripts " + source + " setup --agent " + id;
    const instruction = spec
      ? `Run \`${$("#install-command").textContent}\` to preview the files.`
      : `Follow ${guide} to verify the package and preview the files with npx.`;
    installRequest.textContent = `Set up EXA skills for ${selected.textContent} in this project. ${instruction} Show me the plan before writing anything. After I approve, install and verify the skills. Leave existing files untouched.`;
    reset($(".copy", install));
    clearTimeout(timers.get(copySetup));
    copySetup.classList.remove("done");
    $("span", copySetup).textContent = "Copy setup prompt";
    clearTimeout(timers.get(copyPrompt));
    copyPrompt.classList.remove("done");
    $("span", copyPrompt).textContent = "Copy prompt";
  }
  for (const host of document.querySelectorAll("[data-host]")) {
    host.onclick = () => {
      $('.host-picker [aria-pressed="true"]').setAttribute(
        "aria-pressed",
        "false",
      );
      host.setAttribute("aria-pressed", "true");
      updateRequest();
    };
  }
  service.addEventListener("input", updateRequest);
  updateRequest();
  function downloadPlan(event, text, name) {
    event.preventDefault();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([text], { type: "text/markdown;charset=utf-8" }),
    );
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 15000);
  }
  function show(id) {
    const source =
      id === "generic"
        ? $("#setup-text")
        : id === "skill"
          ? $("#skill-text")
          : $("#agent-" + id);
    const { title, guide, docs, download: file } = source.dataset;
    const skill = id === "skill";
    const plan = id.startsWith("plan-");
    const isPrompt = source.hasAttribute("data-prompt");
    $("#agent-kind").textContent = plan
      ? "Offboarding plan"
      : isPrompt
        ? "Agent prompt"
        : "Agent setup";
    const filename = file || (skill ? "SKILL.md" : "SETUP.md");

    const name = filename
      .split("/")
      .at(-1)
      .replace(/\.txt$/, "");
    $("#agent-title").textContent =
      title || (skill ? "Export anything" : "Ask your agent");
    $("#agent-guide").textContent =
      guide ||
      (skill
        ? "Paste this skill into your agent, or save it in an export-anything skill directory."
        : "Paste into Codex, Claude Code, Gemini CLI or another agent. You can start planning without installing anything.");
    $("#host-docs").href = docs || "integration.html#agents";
    content.textContent = setupText(source);
    take.classList.remove("done");
    clearTimeout(timers.get(take));
    $("span", take).textContent = plan
      ? "Copy plan"
      : isPrompt
        ? "Copy prompt"
        : skill
          ? "Copy skill"
          : "Copy code";
    download.href = filename;
    download.download = name;
    download.onclick = plan
      ? (event) => downloadPlan(event, content.textContent, name)
      : null;
    $("span", download).textContent = isPrompt ? "SETUP.md" : name;
    dialog.showModal();
    content.scrollTop = 0;
  }
  for (const btn of document.querySelectorAll("[data-open]")) {
    btn.onclick = () => show(btn.dataset.open);
  }
  wireCopyButtons(setupText, (source) => {
    if (source === prompt || source === installRequest) {
      window.getSelection().selectAllChildren(source);
      $("#message").textContent = "Prompt selected. Copy the selected text.";
      return;
    }
    if (!dialog.open)
      show(
        source.id.startsWith("agent-plan-")
          ? source.id.slice(6)
          : source.id === "skill-text"
            ? "skill"
            : "generic",
      );
    const range = document.createRange();
    range.selectNodeContents(content);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    $("#agent-guide").textContent =
      "Clipboard access is unavailable. Copy the selected text or download the file.";
  });
  dialog.onclick = (event) => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (
      event.clientX < r.left ||
      event.clientX > r.right ||
      event.clientY < r.top ||
      event.clientY > r.bottom
    )
      dialog.close();
  };
} else {
  // A reader may paste the prompt into an agent outside the checkout.
  const draft = $("#draft-prompt");
  if (draft) {
    const directory = new URL(".", location.href);
    directory.username = directory.password = "";
    draft.textContent +=
      "\n\nEXA field notes and template\n" +
      new URL("knowledge.json", directory).href +
      "\n" +
      new URL("docs/knowledge/TEMPLATE.md", directory).href;
  }
  wireCopyButtons(
    (source) => source.textContent,
    (source) => {
      source.closest("details").open = true;
      window.getSelection().selectAllChildren(source);
      $("#message").textContent = "Prompt selected. Copy the selected text.";
    },
  );
}

const noteSearch = $(".note-search");
if (noteSearch) {
  const input = $("input", noteSearch);
  const groups = [...document.querySelectorAll("article h3")]
    .map((heading) => {
      const list = heading.nextElementSibling;
      const entries = [...list.querySelectorAll("li a[data-terms]")].map(
        (link) => ({
          row: link.closest("li"),
          text: (heading.textContent + " " + link.dataset.terms).toLowerCase(),
        }),
      );
      return { heading, list, entries };
    })
    .filter((group) => group.entries.length);
  const filterNotes = () => {
    const terms = input.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const { heading, list, entries } of groups) {
      let shown = 0;
      for (const { row, text } of entries) {
        row.hidden = !terms.every((term) => text.includes(term));
        if (!row.hidden) shown++;
      }
      heading.hidden = list.hidden = shown === 0;
      count += shown;
    }
    $("output", noteSearch).textContent =
      count === 1 ? "1 note" : count + " notes";
  };
  input.addEventListener("input", filterNotes);
  filterNotes();
  noteSearch.hidden = false;
}
