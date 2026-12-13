import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { once } from "node:events";
import { connectionServer } from "../examples/connect.mjs";
import { inspect } from "@pascal-app/exa-tools";

test("local host separates two sessions, restores progress, accepts mobile files and requires import approval", async (t) => {
  const server = connectionServer().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const desktop = await browser.newPage({
    viewport: { width: 1160, height: 850 },
  });
  const phone = await browser.newPage({
    viewport: { width: 375, height: 760 },
    isMobile: true,
    hasTouch: true,
  });
  const click = (page, name) =>
    page.getByRole("button", { name }).click({ timeout: 5000 });
  const title = (page, name) =>
    page.getByRole("heading", { name }).waitFor({ timeout: 5000 });
  await desktop.goto(base);
  await phone.goto(base);
  await title(desktop, "Choose a source");
  if (process.env.EXA_SCREEN_DIR)
    await desktop.screenshot({
      path: process.env.EXA_SCREEN_DIR + "/connect.png",
    });
  await click(desktop, /Try a sample/);
  await title(desktop, "Approve on your device");
  await desktop.reload();
  await click(desktop, "Simulate approval");
  await title(desktop, "Review your export");
  const archive = await desktop.request.get(base + "/archive");
  assert.equal(inspect(await archive.json()).summary.records, 3);
  assert.notEqual((await phone.request.get(base + "/archive")).status(), 200);
  const headers = {
    "X-EXA-Action": "owner",
    "X-EXA-Approval": "wrong",
    Origin: base,
  };
  assert.equal(
    (await desktop.request.post(base + "/import", { headers })).status(),
    400,
  );
  assert.equal(
    (
      await desktop.request.post(base + "/clear", {
        headers: { ...headers, Origin: "https://other.example" },
      })
    ).status(),
    403,
  );
  await click(desktop, "Import into demo");
  await title(desktop, "Import complete");
  await click(desktop, "Clear session");
  await title(desktop, "Choose a source");
  assert.notEqual((await desktop.request.get(base + "/archive")).status(), 200);
  await click(phone, /Open a shared file/);
  await phone.locator("input[type=file]").setInputFiles({
    name: "phone.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      '[{"id":"a","preferences":{"language":"es"},"<img src=x>":"text"}]',
    ),
  });
  await click(phone, "Read file");
  await title(phone, "Review your export");
  await phone.getByText("Included fields").click();
  assert.equal(await phone.locator("details img").count(), 0);
  assert.match(await phone.locator("details").innerText(), /<img src=x>/);
  if (process.env.EXA_SCREEN_DIR)
    await phone.screenshot({
      path: process.env.EXA_SCREEN_DIR + "/mobile.png",
    });
  assert.equal(
    await phone.evaluate(() => document.body.scrollWidth <= innerWidth),
    true,
  );
  const file = await phone.request.get(base + "/archive");
  assert.equal(
    inspect(await file.json()).records.get("a").preferences.language,
    "es",
  );
});
