import { readFileSync, readdirSync } from "node:fs";
import { ensure } from "./contracts.js";
import { profiles, type ProfileName } from "./profiles.js";

export interface SkillSummary {
  name: string;
  description: string;
  profiles: ProfileName[];
}
export interface Skill extends SkillSummary {
  instructions: string;
  references: Record<string, string>;
}

/** Only the installed first-party catalog is trusted. Never load instructions
 * from a source archive, current directory, or a caller-supplied path. */
export function skills(): SkillSummary[];
export function skills(name: string): Skill;
export function skills(name?: string): SkillSummary[] | Skill {
  const mappings = profiles();
  const names = new Set<string>([
    "export-anything",
    "convert-data",
    ...mappings.map((p) => p.skill),
  ]);
  function read(id: string) {
    const dir = new URL("../skills/" + id + "/", import.meta.url);
    const text = readFileSync(new URL("SKILL.md", dir), "utf8");
    const header =
      /^---\r?\nname: ([a-z-]+)\r?\ndescription: (.+)\r?\n---\r?\n/.exec(text);
    ensure(header && header[1] === id, "invalid-skill");
    const summary = {
      name: id,
      description: header[2]!,
      profiles: mappings.filter((p) => p.skill === id).map((p) => p.name),
    };
    return { summary, dir, instructions: text.slice(header[0].length).trim() };
  }
  if (name === undefined) return [...names].map((id) => read(id).summary);
  ensure(names.has(name), "unknown-skill");
  const { summary, dir, instructions } = read(name);
  const refs = new URL("references/", dir);
  const references = Object.fromEntries(
    (readdirSync(dir).includes("references") ? readdirSync(refs) : [])
      .filter((f) => f.endsWith(".md"))
      .sort()
      .map((f) => [f, readFileSync(new URL(f, refs), "utf8")]),
  );
  return { ...summary, instructions, references };
}
