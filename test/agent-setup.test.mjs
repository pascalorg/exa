import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  readdir,
  readFile,
  writeFile,
  mkdir,
  rm,
  symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";

async function workspace(t) {
  const cwd = await mkdtemp(join(tmpdir(), "exa-agent-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  return cwd;
}
function run(cwd, agent, approval, code = 0) {
  const args = [resolve("dist/cli.js"), "setup", "--agent", agent];
  if (approval) args.push("--approve", approval);
  const { status, stderr, stdout } = spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
  });
  assert.equal(status, code, stderr || stdout);
  return JSON.parse(code === 1 ? stderr : stdout);
}

for (const [agent, folder] of [
  ["codex", ".agents/skills"],
  ["claude", ".claude/skills"],
  ["gemini", ".gemini/skills"],
]) {
  test(
    agent + " previews, installs complete skills and verifies repeat runs",
    async (t) => {
      const cwd = await workspace(t);
      const plan = run(cwd, agent);
      assert.equal(plan.folder, folder);
      assert.equal(plan.status, "preview");
      assert.equal(plan.skills.length, 7);
      assert.deepEqual(await readdir(cwd), []);
      assert.match(plan.approval, /^[a-f0-9]{64}$/);
      assert.equal(run(cwd, agent, plan.approval).status, "installed");
      for (const { name, files } of plan.skills) {
        for (const file of files)
          assert.deepEqual(
            await readFile(join(cwd, folder, name, file)),
            await readFile(join("skills", name, file)),
          );
      }
      assert.equal(run(cwd, agent).status, "ready");
      const ref = join(cwd, folder, "convert-bim/references/revit-ifc.md");
      await writeFile(ref, "my edits");
      assert.equal(run(cwd, agent, undefined, 2).status, "blocked");
      assert.equal(run(cwd, agent, plan.approval, 1).error, "skill-conflict");
      assert.equal(await readFile(ref, "utf8"), "my edits");
    },
  );
}
test("approval binds agent and workspace, refuses links and conflicts before writes", async (t) => {
  const cwd = await workspace(t),
    other = await workspace(t);
  const { approval } = run(cwd, "codex");
  assert.equal(run(other, "codex", approval, 1).error, "approval-required");
  assert.equal(run(cwd, "claude", approval, 1).error, "approval-required");
  assert.equal(run(cwd, "../", undefined, 1).error, "unknown-agent");
  assert.deepEqual(await readdir(cwd), []);
  await symlink(other, join(cwd, ".agents"));
  assert.equal(run(cwd, "codex", approval, 1).error, "unsafe-skill-path");
  assert.deepEqual(await readdir(other), []);
  const folder = join(other, ".agents/skills");
  await mkdir(join(folder, "convert-social"), { recursive: true });
  const blocked = run(other, "codex", undefined, 2);
  assert.equal(blocked.status, "blocked");
  assert.equal(blocked.approval, undefined);
  assert.deepEqual(await readdir(folder), ["convert-social"]);
});
