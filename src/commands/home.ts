import type { CommandContext } from "../context.js";
import { asNumber, asString } from "../lib/coerce.js";
import type { AxiRenderable } from "../lib/output.js";
import { VERSION } from "../version.js";

/**
 * AXI principles 7, 8, 9: no-argument home view is live state, not help.
 * Calls only free commands (`serpapi --version` and `serpapi account`) and
 * degrades gracefully when serpapi-cli is missing, offline, or unauthenticated.
 */
export async function homeCommand(
  _args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const out: Record<string, unknown> = {
    tool: `serpapi-axi ${VERSION}`,
    cli: ctx.bin,
  };

  try {
    const ver = await ctx.runner({ args: ["--version"], expectJson: false });
    out["serpapi_cli"] = ver.stdout.trim() || "installed";
  } catch (error) {
    out["serpapi_cli"] = "missing";
    out["setup"] = "brew install serpapi/tap/serpapi && serpapi login";
    out["error"] = error instanceof Error ? error.message : String(error);
    out["help"] = [
      "Install serpapi-cli: https://serpapi.com/integrations/cli",
      "Run `serpapi-axi --help` for the command list",
    ];
    return out;
  }

  try {
    const acct = await ctx.runner({ args: ["account"], expectJson: true });
    if (acct.json && typeof acct.json === "object" && !Array.isArray(acct.json)) {
      const a = acct.json as Record<string, unknown>;
      out["plan"] = asString(a["plan_name"]) ?? "unknown";
      const left = asNumber(a["total_searches_left"]);
      const perMonth = asNumber(a["searches_per_month"]);
      if (left !== undefined) {
        out["searches_left"] = perMonth !== undefined ? `${left} / ${perMonth}` : left;
      }
      const rate = asNumber(a["account_rate_limit_per_hour"]);
      if (rate !== undefined) out["hourly_limit"] = rate;
      out["auth"] = "ok";
    }
  } catch {
    out["auth"] = "not configured (run `serpapi login` or set SERPAPI_KEY)";
  }

  out["commands"] =
    "account archive search extract map crawl image locations login version completion raw";
  out["help"] = [
    "Run `serpapi-axi search engine=google q=coffee` to run a search",
    "Run `serpapi-axi extract https://example.com --output md` to extract a page",
    "Run `serpapi-axi locations q=Austin --limit 3` for free location lookup",
    "Run `serpapi-axi <command> --help` for detailed command usage",
  ];
  return out;
}
