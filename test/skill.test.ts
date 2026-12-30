import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COMMAND_NAMES } from "../src/index.js";

const root = process.cwd();

describe("packaged skill", () => {
  it("passes check-skill.mjs", () => {
    const out = execFileSync(process.execPath, [join(root, "scripts/check-skill.mjs")], {
      encoding: "utf8",
    });
    expect(out).toContain("up to date");
  });

  it("has no root SKILL.md shadowing skills/serpapi-axi/SKILL.md", () => {
    expect(existsSync(join(root, "SKILL.md"))).toBe(false);
    expect(existsSync(join(root, "skills/serpapi-axi/SKILL.md"))).toBe(true);
  });

  it("quotes description and documents every command", () => {
    const text = readFileSync(join(root, "skills/serpapi-axi/SKILL.md"), "utf8");
    expect(text).toMatch(/^name:\s*serpapi-axi$/m);
    expect(text).toMatch(/^description:\s*".+"$/m);
    for (const cmd of COMMAND_NAMES) {
      expect(text).toContain(`serpapi-axi ${cmd}`);
    }
  });
});
