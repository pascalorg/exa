const content = document.querySelector("#content");
const notice = document.querySelector("#error");
let plan;
let timer;
const clear =
  '<button class="secondary" data-go="clear">Clear session</button>';
function show(step, title, description, body) {
  document.querySelectorAll("li").forEach((node, i) => {
    if (i === step) node.setAttribute("aria-current", "step");
    else node.removeAttribute("aria-current");
  });
  // Only fixed UI strings, validated counts and local times are rendered.
  content.innerHTML = "<h1>" + title + "</h1><p>" + description + "</p>" + body;
}
function render({ mode, status, receipt, googleEnabled, review }) {
  clearTimeout(timer);
  plan = review;
  if (!status)
    return show(
      0,
      "Choose a source",
      "Create a portable archive. You’ll review what came across before anything is imported.",
      '<button class="row" data-go="demo"><span>Try a sample workspace<small>Three contacts, preferences and a simulated MFA check</small></span></button>' +
        '<button class="row" data-go="file"><span>Open a shared file<small>From a phone or app · CSV, JSON or HTML</small></span></button>' +
        '<button class="row" data-go="' +
        (googleEnabled ? "google" : "setup") +
        '"><span>Google Contacts<small>' +
        (googleEnabled
          ? "Read contacts with your Google account"
          : "Set up a Google OAuth client to connect") +
        "</small></span></button>",
    );
  const { phase, pages, records, coverage } = status;
  if (phase === "needs-owner") {
    if (mode === "demo")
      return show(
        1,
        "Approve on your device",
        "Two sample contacts are saved. Imagine the provider has sent a verification request to your phone. Confirm below to simulate approval and resume.",
        '<div class="actions"><button data-go="verify">Simulate approval</button>' +
          clear +
          "</div>",
      );
    return show(
      1,
      "Continue with Google",
      "Sign in and complete verification on Google. EXA will read names, emails, phones, addresses, organizations, birthdays and custom fields. Your archive stays in this session.",
      '<div class="actions"><button data-go="authorize">Continue with Google</button>' +
        clear +
        "</div>",
    );
  }
  if (phase === "reading" || phase === "waiting") {
    timer = setTimeout(() => request("status"), 1500);
    return show(
      1,
      phase === "waiting" ? "Waiting to retry" : "Reading records",
      pages +
        " pages saved. " +
        (phase === "waiting"
          ? "EXA will try again at " +
            new Date(status.retryAt).toLocaleTimeString() +
            "."
          : "You can leave this tab open."),
      clear,
    );
  }
  if (receipt)
    return show(
      2,
      "Import complete",
      receipt.created +
        " records were added to the local demo. Clear this session to remove them.",
      '<div class="actions"><a href="/archive" download>Download archive</a>' +
        clear +
        "</div>",
    );
  if (phase === "review" || phase === "partial") {
    const labels = {
      unknown: "No independent total",
      partial: "Gaps detected",
      "count-matched": "Count matched",
    };
    const explanation =
      phase === "partial"
        ? "Some records failed coverage checks. You can download the archive for review. Import is blocked."
        : "Download a copy or import all fields into this temporary workspace. The source stays unchanged.";
    show(
      2,
      "Review your export",
      explanation,
      "<dl><dt>Records</dt><dd>" +
        records +
        "</dd><dt>Pages</dt><dd>" +
        pages +
        "</dd><dt>Coverage</dt><dd>" +
        labels[coverage] +
        "</dd>" +
        (review
          ? "<dt>Fields to keep</dt><dd>" + review.fields.length + "</dd>"
          : "") +
        "</dl>" +
        (review
          ? "<details><summary>Included fields</summary><ul></ul></details>"
          : "") +
        '<div class="actions"><a href="/archive" download>Download archive</a>' +
        (review
          ? '<button class="secondary" data-go="import">Import into demo</button>'
          : "") +
        clear +
        "</div>",
    );
    for (const field of review?.fields ?? []) {
      const item = document.createElement("li");
      item.textContent = field;
      content.querySelector("ul").append(item);
    }
    return;
  }
  const reason = {
    "scope-changed":
      "The account changed. Sign in with the original account in a new session.",
    denied: "Access wasn’t granted. You can start again or choose a file.",
    "invalid-id":
      "The record ID is missing or invalid. Check the ID field name.",
    "sandbox-unavailable":
      "Start Docker and run ./dist/cli.js setup, then try again.",
    "invalid-page": "Check the file format and headers or try a fresh export.",
  };
  show(
    1,
    "Export stopped",
    reason[status.reason] ||
      "This source could not be read safely. Try a fresh file or start a new session.",
    clear,
  );
}
function error(message) {
  notice.textContent = message;
  notice.hidden = false;
}
async function request(action, body) {
  clearTimeout(timer);
  const headers = { "X-EXA-Action": "owner" };
  if (action === "import") headers["X-EXA-Approval"] = plan.approval;
  const buttons = [...document.querySelectorAll("button")];
  buttons.forEach((b) => (b.disabled = true));
  try {
    const response = await fetch(
      "/" + action,
      action === "status" ? {} : { method: "POST", headers, body },
    );
    if (!response.ok)
      return error(
        response.status === 401
          ? "Session expired. Reload this page to start again."
          : "That action could not be completed. Check your input or reload to see progress.",
      );
    const result = await response.json();
    if (result.location) {
      location.assign(result.location);
      return;
    }
    render(result);
  } catch {
    error("Cannot reach EXA. Check the local server and reload.");
  } finally {
    buttons.forEach((b) => (b.disabled = false));
  }
}
content.addEventListener("click", (e) => {
  const go = e.target.closest("button")?.dataset.go;
  if (!go) return;
  notice.hidden = true;
  if (go === "setup")
    return show(
      1,
      "Connect Google Contacts",
      "Enable the People API and create a web OAuth client. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the server environment and restart the example.",
      "<p>Register this callback in Google Cloud<br><code>" +
        location.origin +
        "/callback</code></p>" +
        clear.replace("Clear session", "Back"),
    );
  if (go === "file")
    return show(
      0,
      "Choose a shared file",
      "On your phone, save the app’s export to Files. Select it here or transfer it to this computer first. Files must be 8 MiB or less.",
      '<form><label>File<input type="file" name="file" required accept=".json,.csv,.html"></label><label>Unique ID field<input name="id" required value="id" maxlength="160"></label><div class="actions"><button>Read file</button>' +
        clear
          .replace("Clear session", "Back")
          .replace("<button", "<button type=button") +
        "</div></form>",
    );
  request(["demo", "google"].includes(go) ? "start?mode=" + go : go);
});
content.addEventListener("submit", (e) => {
  e.preventDefault();
  const form = new FormData(e.target);
  const file = form.get("file");
  if (file.size > 8388608) return error("Choose a file up to 8 MiB.");
  notice.hidden = true;
  const params = new URLSearchParams({
    mode: "file",
    format: file.name.split(".").pop().toLowerCase(),
    id: form.get("id"),
  });
  request("start?" + params, file);
});
if (location.search) {
  error("Sign-in could not be verified. Start sign-in again.");
  history.replaceState(null, "", "/");
}
request("status");
