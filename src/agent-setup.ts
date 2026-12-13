import { lstat, mkdir, readdir, readFile, realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { ensure, fingerprint, sha } from "./contracts.js";
import { publish, readLocal } from "./files.js";
import { skills } from "./skills.js";

export const agentFolders = {
  codex: ".agents/skills",
  claude: ".claude/skills",
  gemini: ".gemini/skills",
} as const;

// Never follow an existing symlink in a project skill path.
const inspect = (path: string) =>
  lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  });

async function directory(root: string, folder: string, create: boolean) {
  let path = root;
  for (const segment of folder.split("/")) {
    path = join(path, segment);
    if (create)
      await mkdir(path, { mode: 0o700 }).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code !== "EEXIST") throw error;
        },
      );
    const info = await inspect(path);
    if (!info && !create) return;
    ensure(
      info?.isDirectory() && (await realpath(path)) === path,
      "unsafe-skill-path",
    );
  }
}

async function bundle(name: string) {
  const files = Object.entries(skills(name).references).map(([ref, body]) => ({
    path: "references/" + ref,
    body,
  }));
  // Publish the entrypoint last so a partially written skill isn't discoverable.
  files.push({
    path: "SKILL.md",
    body: await readFile(
      new URL("../skills/" + name + "/SKILL.md", import.meta.url),
      "utf8",
    ),
  });
  return files;
}
type Bundle = Awaited<ReturnType<typeof bundle>>;

async function status(folder: string, files: Bundle) {
  const info = await inspect(folder);
  if (!info) return "create";
  if (!info.isDirectory()) return "conflict";
  const refs = files.filter((f) => f.path.startsWith("references/"));
  if ((await readdir(folder)).length !== (refs.length ? 2 : 1))
    return "conflict";
  const dir = join(folder, "references");
  if (
    refs.length &&
    (!(await inspect(dir))?.isDirectory() ||
      (await readdir(dir)).length !== refs.length)
  )
    return "conflict";
  for (const file of files) {
    const path = join(folder, file.path);
    if (
      !(await inspect(path))?.isFile() ||
      (await readLocal(path, undefined, true)) !== file.body
    )
      return "conflict";
  }
  return "unchanged";
}

export async function setupAgent(agent: string, approve?: string) {
  ensure(Object.hasOwn(agentFolders, agent), "unknown-agent");
  const workspace = await realpath(".");
  ensure(workspace !== (await realpath(homedir())), "unsafe-skill-path");
  const folder = agentFolders[agent as keyof typeof agentFolders];
  await directory(workspace, folder, false);
  const root = join(workspace, folder);
  const bundles = await Promise.all(
    skills().map(async ({ name }) => {
      const files = await bundle(name);
      return { name, files, status: await status(join(root, name), files) };
    }),
  );
  const plan = {
    agent,
    workspace,
    folder,
    skills: bundles.map(({ name, status, files }) => ({
      name,
      status,
      files: files.map(({ path }) => path),
    })),
  };
  if (bundles.some((s) => s.status === "conflict")) {
    ensure(approve === undefined, "skill-conflict");
    return {
      ...plan,
      status: "blocked",
      next: "Resolve the conflicting folders and preview again. No files changed.",
    };
  }
  const additions = bundles.filter((s) => s.status === "create");
  if (!additions.length)
    return {
      ...plan,
      status: "ready",
      next: "Reload skills in this workspace and ask for an export.",
    };
  const approval = fingerprint({
    plan,
    contents: bundles.map((s) => s.files.map((f) => sha(f.body))),
  });
  if (approve === undefined)
    return {
      ...plan,
      status: "preview",
      approval,
      next:
        "Review the paths. To install, repeat this command with --approve " +
        approval,
    };
  ensure(approve === approval, "approval-required");
  await directory(workspace, folder, true);
  for (const { name, files } of additions) {
    const dest = join(root, name);
    await mkdir(dest, { mode: 0o700 });
    if (files.length > 1)
      await mkdir(join(dest, "references"), { mode: 0o700 });
    for (const { path, body } of files) await publish(join(dest, path), body);
    ensure((await status(dest, files)) === "unchanged", "skill-conflict");
  }
  return {
    agent,
    workspace,
    folder,
    status: "installed",
    installed: additions.map((s) => s.name),
    next: "Reload skills in this workspace and ask for an export.",
  };
}
