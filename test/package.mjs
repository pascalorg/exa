// Exercise the built tarball with an independent consumer and no checkout-relative paths.
// Run after npm test. The package install needs a registry or cached dependencies.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtemp,
  readFile,
  writeFile,
  rm,
  stat,
  realpath,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const root = process.cwd();
const app = await mkdtemp(join(tmpdir(), "exa-consumer-"));
function run(cmd, args, cwd = app) {
  return execFileSync(cmd, args, {
    cwd,
    encoding: "utf8",
    timeout: 120000,
    stdio: ["ignore", "pipe", "pipe"],
  });
}
try {
  const [pkg] = JSON.parse(
    run(
      "npm",
      ["pack", "--json", "--ignore-scripts", "--pack-destination", "dist"],
      root,
    ),
  );
  assert.ok(
    pkg.files.every(
      ({ path }) =>
        !/(^|\/)\.env|\.tgz$|\.exa\.json$|^dist\/worker\./.test(path),
    ),
  );
  await writeFile(
    join(app, "package.json"),
    JSON.stringify({ private: true, type: "module" }),
  );
  run("npm", [
    "install",
    "--ignore-scripts",
    "--no-audit",
    "--no-fund",
    join(root, "dist", pkg.filename),
  ]);
  const installed = join(app, "node_modules/@pascal-app/exa-tools");
  const exa = (...args) =>
    JSON.parse(run(join(app, "node_modules/.bin/exa"), args));
  let links = 0;
  for (const { path } of pkg.files.filter((f) => f.path.endsWith(".md"))) {
    const contents = await readFile(join(installed, path), "utf8");
    for (const [, link] of contents.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
      if (link.includes("://")) continue;
      const actual = resolve(installed, dirname(path), link);
      assert.ok(actual.startsWith(installed + "/"), link);
      await stat(actual);
      links++;
    }
  }
  // Use only the installed package. Never resolve a similarly named CLI online.
  const preview = JSON.parse(
    run("npx", [
      "--offline",
      "--no-install",
      "@pascal-app/exa-tools",
      "setup",
      "--agent",
      "codex",
    ]),
  );
  assert.equal(preview.status, "preview");
  assert.equal(
    exa("setup", "--agent", "codex", "--approve", preview.approval).status,
    "installed",
  );
  assert.equal(exa("setup", "--agent", "codex").status, "ready");
  const catalog = exa("skills");
  const profiles = exa("profiles");
  assert.ok(profiles.length > 0);
  for (const skill of catalog) {
    const { directory } = exa("skills", skill.name, "--path");
    assert.equal(
      directory,
      join(await realpath(installed), "skills", skill.name),
    );
    assert.ok(exa("skills", skill.name).instructions);
  }
  for (const { name, skill } of profiles) {
    assert.ok(
      catalog.some((s) => s.name === skill && s.profiles.includes(name)),
    );
    const demo = exa("demo", name);
    assert.equal(demo.summary.profile, name);
    assert.equal(demo.example.length, demo.summary.expected);
    assert.ok(!demo.summary.blocked);
  }
  const sample = await readFile(join(installed, "README.md"), "utf8");
  const snippet = sample.match(/\x60{3}js\n([\s\S]+?)\n\x60{3}/)[1];
  const smoke =
    snippet +
    "\n" +
    `
 import {profiles,skills,type Destination} from "@pascal-app/exa-tools";
 import {conversionMcpServer} from "@pascal-app/exa-tools/mcp";
 const app:Destination={target:plan.report.target,async put(record){
   if (record.data.amountMinor !== "-1234") throw Error("wrong amount");
   return "created";
 }};
 if(!plan.report.approval)throw Error("blocked");
 // Simulate a separate approval for this synthetic fixture only.
 const result=await plan.commit(app,plan.report.approval);
 if(result.created!==1)throw Error("wrong count");
 for(const p of profiles()) if(!skills(p.skill).profiles.includes(p.name))throw Error("missing skill");
 await conversionMcpServer(plan.report).close();
 `;
  await writeFile(join(app, "smoke.mts"), smoke);
  run(join(root, "node_modules/.bin/tsc"), [
    "--strict",
    "--noEmit",
    "--skipLibCheck",
    "--target",
    "es2024",
    "--module",
    "nodenext",
    "--typeRoots",
    join(root, "node_modules/@types"),
    "smoke.mts",
  ]);
  run(process.execPath, ["smoke.mts"]);
  console.log(
    pkg.filename,
    { skills: catalog.length, profiles: profiles.length, links },
    "CLI, README, SDK, types and MCP passed",
  );
} finally {
  await rm(app, { recursive: true, force: true });
}
