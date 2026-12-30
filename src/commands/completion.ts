import { AxiError } from "axi-sdk-js";
import type { CommandContext } from "../context.js";
import { forbidExtraPositionals, parseFlags, requirePositional } from "../lib/args.js";
import type { AxiRenderable } from "../lib/output.js";

const SHELLS = ["bash", "zsh", "fish", "powershell"] as const;

export const COMPLETION_HELP = `serpapi-axi completion - generate shell autocompletion script via serpapi-cli

usage:
  serpapi-axi completion <bash|zsh|fish|powershell>`;

export async function completionCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { positionals } = parseFlags(args, "serpapi-axi completion", {});
  const shell = requirePositional(positionals, 0, "bash|zsh|fish|powershell", "serpapi-axi completion");
  forbidExtraPositionals(positionals, 1, "serpapi-axi completion");

  if (!SHELLS.includes(shell as (typeof SHELLS)[number])) {
    throw new AxiError(
      `serpapi-axi completion: unsupported shell "${shell}" (must be one of: ${SHELLS.join(", ")})`,
      "VALIDATION_ERROR",
    );
  }

  const res = await ctx.runner({ args: ["completion", shell], expectJson: false });
  return res.stdout;
}
