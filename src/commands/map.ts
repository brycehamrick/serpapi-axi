import { AxiError } from "axi-sdk-js";
import type { CommandContext } from "../context.js";
import { forbidExtraPositionals, oneOf, parseFlags } from "../lib/args.js";
import { asRecord, asRecordArray, asString } from "../lib/coerce.js";
import { emptyState, renderResult, stableRows, type AxiRenderable } from "../lib/output.js";
import {
  getParamValue,
  MAP_OUTPUT_FORMATS,
  parseKvParam,
  splitKvPositionals,
  validateHttpUrl,
} from "../lib/params.js";
import {
  appendGlobalCliFlags,
  attachDiagnostics,
  COMMON_FLAGS,
  extractMetadataSummary,
  renderJqResult,
  renderTextResponse,
} from "./shared.js";

export const MAP_HELP = `serpapi-axi map - list a website's URLs with the Extract API (extract mode=map)

usage:
  serpapi-axi map <url> [key=value...] [flags]

examples:
  serpapi-axi map https://books.toscrape.com
  serpapi-axi map https://books.toscrape.com --jq ".urls[].url"
  serpapi-axi map https://www.example.com --no-sitemap --include-subdomains

flags:
  --no-sitemap          only the page's links, skip /sitemap.xml
  --include-subdomains  also include other subdomains
  --output <json|md>    output format (default json)
  --param <key=value>   extra API parameter (repeatable)
  --fields <expr>       server-side json_restrictor filter
  --jq <expr>           local jq filter applied by serpapi-cli
  --timeout <dur>       CLI HTTP timeout (seconds or duration like 2m)
  --debug               include request debug trace lines
  --full                show all discovered URLs (default caps at 50)
  --json                print raw JSON from serpapi-cli

cost:
  - 1 search credit; cached and failed requests are free.`;

export async function mapCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi map", {
    ...COMMON_FLAGS,
    "no-sitemap": { type: "boolean" },
    "include-subdomains": { type: "boolean" },
    output: { type: "string" },
    param: { type: "string", multiple: true },
  });

  const { params: posParams, words } = splitKvPositionals(positionals, "serpapi-axi map");
  const flagParams: Array<{ key: string; value: string }> = [];
  if (Array.isArray(values["param"])) {
    for (const entry of values["param"]) {
      flagParams.push(parseKvParam(entry, "serpapi-axi map"));
    }
  }
  const allParams = [...posParams, ...flagParams];
  forbidExtraPositionals(words, 1, "serpapi-axi map");

  const rawUrl = words[0] ?? getParamValue(allParams, "url");
  if (!rawUrl) {
    throw new AxiError("serpapi-axi map: missing <url>", "VALIDATION_ERROR", [
      "Example: serpapi-axi map https://example.com",
    ]);
  }
  const url = validateHttpUrl(rawUrl, "serpapi-axi map");

  const outputFlag = oneOf(values, "output", MAP_OUTPUT_FORMATS);
  const outputValue = outputFlag ?? getParamValue(allParams, "output") ?? "json";

  const cliArgs = ["map", url];
  for (const p of allParams) {
    if (p.key === "url") continue;
    if (p.key === "output" && outputFlag !== undefined) continue;
    cliArgs.push(`${p.key}=${p.value}`);
  }
  if (values["no-sitemap"] === true) cliArgs.push("include_sitemap=false");
  if (values["include-subdomains"] === true) cliArgs.push("include_subdomains=true");
  if (outputFlag !== undefined && outputFlag !== "json") cliArgs.push(`output=${outputFlag}`);
  appendGlobalCliFlags(cliArgs, values, "serpapi-axi map", { allowFields: true });

  const isTextOutput = outputValue !== "json";
  const hasJq = values["jq"] !== undefined;
  const result = await ctx.runner({
    args: cliArgs,
    expectJson: !isTextOutput && !hasJq,
  });

  if (isTextOutput) {
    return renderTextResponse(
      result.stdout,
      outputValue,
      values["full"] === true,
      values["json"] === true,
      result,
      values,
      ["Use --output json for structured URL list and search_id"],
    );
  }
  if (hasJq) {
    return renderJqResult(result, values["json"] === true, values);
  }

  const raw = asRecord(result.json) ?? {};
  if (values["json"] === true) {
    return JSON.stringify(raw, null, 2);
  }

  const urls = asRecordArray(raw["urls"]);
  if (urls.length === 0) {
    return emptyState(`0 URLs discovered for ${url}`);
  }

  const full = values["full"] === true;
  const limit = full ? urls.length : 50;
  const meta = extractMetadataSummary(raw);
  const out: Record<string, unknown> = {
    url,
    search_id: meta?.["id"],
    credits_consumed: meta?.["credits_consumed"],
    total_urls: urls.length,
    showing: Math.min(urls.length, limit),
    urls: stableRows(
      urls.slice(0, limit).map((row) => ({
        url: asString(row["url"]),
        source: asString(row["source"]),
      })),
    ),
  };
  attachDiagnostics(out, result, values);
  const help: string[] = [];
  if (urls.length > limit) {
    help.push(`Showing ${limit} of ${urls.length} URLs \u2014 rerun with --full for all`);
  }
  const firstUrl = asString(urls[0]?.["url"]);
  if (firstUrl) {
    help.push(`Extract a page: serpapi-axi extract ${firstUrl} --output md`);
  }
  if (help.length > 0) out["help"] = help;
  return renderResult(out, false);
}
