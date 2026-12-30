import type { CommandContext } from "../context.js";
import { forbidExtraPositionals, parseFlags } from "../lib/args.js";
import { asNumber, asString } from "../lib/coerce.js";
import { renderResult, type AxiRenderable } from "../lib/output.js";
import {
  appendGlobalCliFlags,
  attachDiagnostics,
  COMMON_FLAGS,
  renderJqResult,
} from "./shared.js";

export const ACCOUNT_HELP = `serpapi-axi account - show plan, usage this month and hour, and searches left (free)

usage:
  serpapi-axi account [--jq <expr>] [--timeout <dur>] [--debug] [--json]

notes:
  - This request is free and does not consume search credits.
  - The API key returned by SerpApi is masked.

flags:
  --jq <expr>       local jq filter applied by serpapi-cli
  --timeout <dur>   HTTP timeout in seconds or duration (e.g. 2m); 0 = none
  --debug           include request debug trace lines
  --json            print raw JSON from serpapi-cli`;

export async function accountCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi account", COMMON_FLAGS);
  forbidExtraPositionals(positionals, 0, "serpapi-axi account");

  const cliArgs = ["account"];
  appendGlobalCliFlags(cliArgs, values, "serpapi-axi account", { allowFields: false });

  const hasJq = values["jq"] !== undefined;
  const result = await ctx.runner({ args: cliArgs, expectJson: !hasJq });

  if (hasJq) {
    return renderJqResult(result, values["json"] === true, values);
  }

  const raw = (result.json && typeof result.json === "object" && !Array.isArray(result.json))
    ? (result.json as Record<string, unknown>)
    : {};

  if (values["json"] === true) {
    return JSON.stringify(raw, null, 2);
  }

  const out: Record<string, unknown> = {
    account_email: asString(raw["account_email"]),
    plan: asString(raw["plan_name"]),
    plan_status: asString(raw["account_status"]),
    searches_per_month: asNumber(raw["searches_per_month"]),
    this_month_usage: asNumber(raw["this_month_usage"]),
    total_searches_left: asNumber(raw["total_searches_left"]),
    this_hour_searches: asNumber(raw["this_hour_searches"]),
    hourly_limit: asNumber(raw["account_rate_limit_per_hour"]),
    extra_credits: asNumber(raw["extra_credits"]),
  };
  attachDiagnostics(out, result, values);
  out["help"] = [
    "Run `serpapi-axi search engine=google q=coffee` to search",
    "Run `serpapi-axi locations q=Austin` for free location lookup",
  ];
  return renderResult(out, false);
}
