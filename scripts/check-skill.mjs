// Guards the packaged skill against drift: valid YAML frontmatter whose name
// matches the package, no root SKILL.md that would shadow skills/<name>/, and
// coverage of every registered command.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { COMMAND_NAMES } from "../dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const name = pkg.name;
const target = join(root, "skills", name, "SKILL.md");

const problems = [];

if (existsSync(join(root, "SKILL.md"))) {
  problems.push("Root SKILL.md exists and would shadow skills/" + name + "/SKILL.md in `npx skills add`");
}

let text = "";
try {
  text = readFileSync(target, "utf8");
} catch {
  console.error(
    `skills/${name}/SKILL.md is missing. The skill directory name must equal the package name so \`npx -y skills@latest add brycehamrick/${name} --skill ${name} -g\` resolves.`,
  );
  process.exit(1);
}

const frontmatter = /^---\n([\s\S]*?)\n---\n/.exec(text);
if (!frontmatter) {
  problems.push("SKILL.md must start with YAML frontmatter (--- ... ---)");
} else {
  const fm = frontmatter[1];
  const fmName = /^name:\s*(.+)$/m.exec(fm)?.[1]?.trim().replace(/^["']|["']$/g, "");
  const fmDescMatch = /^description:\s*(.+)$/m.exec(fm);
  const rawDesc = fmDescMatch?.[1]?.trim() ?? "";

  if (fmName !== name) {
    problems.push(`frontmatter name is "${fmName}", expected "${name}"`);
  }
  if (!rawDesc) {
    problems.push("frontmatter description is missing");
  } else {
    const isQuoted =
      (rawDesc.startsWith('"') && rawDesc.endsWith('"')) ||
      (rawDesc.startsWith("'") && rawDesc.endsWith("'"));
    if (!isQuoted && rawDesc.includes(": ")) {
      problems.push('frontmatter description contains ": " and must be quoted for strict YAML parsing');
    }
    const unquoted = isQuoted ? rawDesc.slice(1, -1) : rawDesc;
    if (unquoted.length < 50) {
      problems.push("frontmatter description is too short to trigger reliably");
    }
    if (unquoted.length > 1024) {
      problems.push(`frontmatter description exceeds 1024 chars (${unquoted.length})`);
    }
  }
}

const body = frontmatter ? text.slice(frontmatter[0].length) : text;
for (const command of COMMAND_NAMES) {
  if (!body.includes(`serpapi-axi ${command}`)) {
    problems.push(`SKILL.md body never mentions "${name} ${command}"`);
  }
}

const validSet = new Set([...COMMAND_NAMES, "upload-image", "<command>"]);
const mentionRe = /serpapi-axi\s+([a-z][a-z0-9-]*)/g;
let match;
while ((match = mentionRe.exec(body)) !== null) {
  const cmd = match[1];
  if (!validSet.has(cmd)) {
    problems.push(`SKILL.md body mentions unknown command "serpapi-axi ${cmd}"`);
  }
}

if (!body.includes("SERPAPI_KEY")) {
  problems.push("SKILL.md does not mention SERPAPI_KEY");
}

if (problems.length > 0) {
  console.error(`skills/${name}/SKILL.md failed checks:`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`skills/${name}/SKILL.md is up to date (${COMMAND_NAMES.length} commands covered).`);
