import { AxiError } from "axi-sdk-js";
import type { CommandContext } from "../context.js";
import type { AxiRenderable } from "../lib/output.js";

export const RAW_HELP = `serpapi-axi raw - pass-through escape hatch to the underlying serpapi CLI

usage:
  serpapi-axi raw <subcommand> [args...]

examples:
  serpapi-axi raw account --jq .total_searches_left
  serpapi-axi raw search engine=google q=coffee --fields "organic_results[0:2]"

notes:
  - Runs serpapi with the given arguments and shell: false.
  - Blocks --api-key and api_key= so secrets never pass via argv.`;

export async function rawCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  if (args.length === 0) {
    throw new AxiError("serpapi-axi raw: missing serpapi arguments", "VALIDATION_ERROR", [
      "Example: serpapi-axi raw account",
    ]);
  }
  for (const arg of args) {
    if (arg === "--api-key" || arg.startsWith("--api-key=") || arg.startsWith("api_key=")) {
      throw new AxiError(
        "serpapi-axi raw: do not pass --api-key or api_key= in arguments",
        "VALIDATION_ERROR",
        ["Run `serpapi login` or set the SERPAPI_KEY environment variable instead"],
      );
    }
  }
  const res = await ctx.runner({ args, expectJson: false });
  return res.stdout;
}
