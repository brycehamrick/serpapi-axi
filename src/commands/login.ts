import { readFileSync } from "node:fs";
import { AxiError } from "axi-sdk-js";
import type { CommandContext } from "../context.js";
import { forbidExtraPositionals, parseFlags, requireConfirm } from "../lib/args.js";
import { renderResult, type AxiRenderable } from "../lib/output.js";

export const LOGIN_HELP = `serpapi-axi login - verify and save a SerpApi API key to serpapi-cli's local config

usage:
  printf %s "$KEY" | serpapi-axi login --stdin --confirm [--json]

security:
  - Requires --confirm because it writes your local serpapi-cli config file.
  - Never accepts --api-key on the command line (avoids ps/shell history leaks).
  - For CI and agent environments, prefer setting SERPAPI_KEY instead of login.
  - For interactive prompt login, run \`serpapi login\` directly in your terminal.`;

export async function loginCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi login", {
    stdin: { type: "boolean" },
    confirm: { type: "boolean" },
    json: { type: "boolean" },
  });
  forbidExtraPositionals(positionals, 0, "serpapi-axi login");

  if (values["stdin"] !== true) {
    throw new AxiError(
      "serpapi-axi login requires --stdin (or run `serpapi login` interactively)",
      "VALIDATION_ERROR",
      [
        'Example: printf %s "$KEY" | serpapi-axi login --stdin --confirm',
        "Or set the SERPAPI_KEY environment variable",
      ],
    );
  }

  requireConfirm(
    values,
    "serpapi-axi login",
    "verify the API key from stdin and overwrite serpapi-cli's saved config",
  );

  const key = readFileSync(0, "utf8").trim();
  if (key.length === 0) {
    throw new AxiError("serpapi-axi login: stdin did not contain an API key", "VALIDATION_ERROR");
  }

  const res = await ctx.runner({
    args: ["login"],
    stdin: `${key}\n`,
    expectJson: false,
  });

  return renderResult(
    {
      status: "ok",
      message: res.stdout.trim() || "API key verified and saved to serpapi-cli config",
      warnings: res.warnings.length > 0 ? res.warnings : undefined,
      help: ["Verify quota with `serpapi-axi account`"],
    },
    values["json"] === true,
  );
}
