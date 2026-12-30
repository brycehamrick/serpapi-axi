import type { CommandContext } from "../context.js";
import { forbidExtraPositionals, parseFlags } from "../lib/args.js";
import { renderResult, type AxiRenderable } from "../lib/output.js";
import { VERSION } from "../version.js";

export const VERSION_HELP = `serpapi-axi version - print serpapi-axi and underlying serpapi CLI versions

usage:
  serpapi-axi version [--json]`;

export async function versionCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi version", {
    json: { type: "boolean" },
  });
  forbidExtraPositionals(positionals, 0, "serpapi-axi version");

  let cliVersion: string | undefined;
  let cliError: string | undefined;
  try {
    const res = await ctx.runner({ args: ["version"], expectJson: false });
    cliVersion = res.stdout.trim();
  } catch (err) {
    cliError = err instanceof Error ? err.message : String(err);
  }

  return renderResult(
    {
      serpapi_axi: VERSION,
      serpapi_cli_bin: ctx.bin,
      serpapi_cli: cliVersion ?? "unavailable",
      error: cliError,
    },
    values["json"] === true,
  );
}
