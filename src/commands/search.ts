import { AxiError } from "axi-sdk-js";
import type { CommandContext } from "../context.js";
import {
  oneOf,
  optionalInt,
  parseFlags,
  requireString,
} from "../lib/args.js";
import { asRecord } from "../lib/coerce.js";
import { renderResult, type AxiRenderable } from "../lib/output.js";
import {
  getParamValue,
  hasParam,
  parseKvParam,
  SEARCH_OUTPUT_FORMATS,
  splitKvPositionals,
} from "../lib/params.js";
import { truncationHint } from "../lib/truncate.js";
import {
  appendGlobalCliFlags,
  attachDiagnostics,
  COMMON_FLAGS,
  renderJqResult,
  renderTextResponse,
  summarizeSearchPayload,
} from "./shared.js";

export const SEARCH_HELP = `serpapi-axi search - run a search with any SerpApi engine

usage:
  serpapi-axi search engine=<engine> [q=<query> | words...] [key=value...] [flags]
  serpapi-axi search --engine <engine> [--query <query>] [--param key=value]... [flags]

examples:
  serpapi-axi search engine=google q=coffee --fields "organic_results[].{title, link}"
  serpapi-axi search engine=google coffee shops --jq ".organic_results[].link"
  serpapi-axi search --engine youtube --param search_query="lofi beats"
  serpapi-axi search engine=google_maps q=pizza ll="@40.7455096,-74.0083012,14z"
  serpapi-axi search engine=google q=coffee --output md
  serpapi-axi search engine=google q=coffee --all-pages --max-pages 3
  serpapi-axi search engine=google_lens --image ./photo.jpg
  serpapi-axi search engine=google q=coffee --async

flags:
  --engine <name>      SerpApi engine (or pass engine=<name>)
  --query <text>       query string mapped to q= (or bare words / q=)
  --param <key=value>  extra API parameter (repeatable)
  --output <fmt>       json (default), md, html, plain, csv
  --all-pages          follow serpapi_pagination.next and merge arrays
  --max-pages <1-100>  page limit for --all-pages (each page = 1 credit)
  --image <file|->     upload image for engine=google_lens
  --no-cache           bypass 1-hour cache (forces a counted search)
  --zero-trace         Enterprise zero-trace mode (skips cache & archive)
  --async              return immediately with search_metadata.id
  --fields <expr>      server-side json_restrictor filter
  --jq <expr>          local jq filter applied by serpapi-cli
  --timeout <dur>      HTTP timeout (seconds or duration like 2m; 0 = none)
  --debug              include request debug trace lines
  --full               disable truncation and default row limits
  --json               print raw JSON from serpapi-cli

cost:
  - 1 credit per successful search (and per page with --all-pages).
  - Identical searches (including --fields) are cached for 1 hour (free).
  - Use \`serpapi-axi archive <search_id>\` to re-read stored searches for free.`;

export async function searchCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi search", {
    ...COMMON_FLAGS,
    engine: { type: "string" },
    query: { type: "string" },
    q: { type: "string" },
    param: { type: "string", multiple: true },
    output: { type: "string" },
    "all-pages": { type: "boolean" },
    "max-pages": { type: "string" },
    image: { type: "string" },
    "no-cache": { type: "boolean" },
    "zero-trace": { type: "boolean" },
    async: { type: "boolean" },
  });

  const { params: posParams, words } = splitKvPositionals(positionals, "serpapi-axi search");
  const flagParams: Array<{ key: string; value: string }> = [];
  const rawRepeated = values["param"];
  if (Array.isArray(rawRepeated)) {
    for (const entry of rawRepeated) {
      flagParams.push(parseKvParam(entry, "serpapi-axi search"));
    }
  }

  const allParams = [...posParams, ...flagParams];
  const engine =
    requireString(values, "engine", "serpapi-axi search") ?? getParamValue(allParams, "engine");
  const queryFlag =
    requireString(values, "query", "serpapi-axi search") ??
    requireString(values, "q", "serpapi-axi search");
  const outputFlag = oneOf(values, "output", SEARCH_OUTPUT_FORMATS);
  const outputValue = outputFlag ?? getParamValue(allParams, "output") ?? "json";
  const allPages = values["all-pages"] === true;
  const maxPages = optionalInt(values, "max-pages", { min: 1, max: 100 });
  const image = requireString(values, "image", "serpapi-axi search");
  const isTextOutput = outputValue !== "json";
  const hasJq = values["jq"] !== undefined;

  if (maxPages !== undefined && !allPages) {
    throw new AxiError(
      "serpapi-axi search: --max-pages requires --all-pages",
      "VALIDATION_ERROR",
      ["Add --all-pages or remove --max-pages"],
    );
  }
  if (allPages && isTextOutput) {
    throw new AxiError(
      "serpapi-axi search: --all-pages cannot be combined with non-JSON output=" + outputValue,
      "VALIDATION_ERROR",
    );
  }
  if (hasJq && isTextOutput) {
    throw new AxiError(
      "serpapi-axi search: --jq cannot be combined with non-JSON output=" + outputValue,
      "VALIDATION_ERROR",
    );
  }
  if (image !== undefined && engine !== undefined && engine !== "google_lens") {
    throw new AxiError(
      `serpapi-axi search: --image requires engine=google_lens (got engine=${engine})`,
      "VALIDATION_ERROR",
    );
  }
  if (engine === undefined && allParams.length === 0 && words.length === 0 && image === undefined) {
    throw new AxiError(
      "serpapi-axi search: provide at least engine=<name> and query parameters",
      "VALIDATION_ERROR",
      ["Example: serpapi-axi search engine=google q=coffee"],
    );
  }

  const cliArgs = ["search"];
  if (engine !== undefined && !hasParam(allParams, "engine")) {
    cliArgs.push(`engine=${engine}`);
  } else if (requireString(values, "engine", "serpapi-axi search") !== undefined) {
    cliArgs.push(`engine=${engine}`);
  }
  for (const p of allParams) {
    if (p.key === "engine" && requireString(values, "engine", "serpapi-axi search") !== undefined) {
      continue;
    }
    if (p.key === "output" && outputFlag !== undefined) continue;
    cliArgs.push(`${p.key}=${p.value}`);
  }
  if (queryFlag !== undefined) cliArgs.push(`q=${queryFlag}`);
  if (words.length > 0) cliArgs.push(...words);
  if (outputFlag !== undefined && outputFlag !== "json") cliArgs.push(`output=${outputFlag}`);
  if (values["no-cache"] === true) cliArgs.push("no_cache=true");
  if (values["zero-trace"] === true) cliArgs.push("zero_trace=true");
  if (values["async"] === true) cliArgs.push("async=true");
  if (allPages) cliArgs.push("--all-pages");
  if (maxPages !== undefined) cliArgs.push("--max-pages", String(maxPages));
  if (image !== undefined) cliArgs.push("--image", image);
  appendGlobalCliFlags(cliArgs, values, "serpapi-axi search", { allowFields: true });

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
      ["Use --output json (default) to inspect structured results and search_id"],
    );
  }

  if (hasJq) {
    return renderJqResult(result, values["json"] === true, values);
  }

  const raw = asRecord(result.json) ?? {};
  if (values["json"] === true) {
    return JSON.stringify(raw, null, 2);
  }

  const { summary, truncatedCount, searchId } = summarizeSearchPayload(raw, {
    full: values["full"] === true,
    rowLimit: 10,
  });
  attachDiagnostics(summary, result, values);

  const help: string[] = [...truncationHint(truncatedCount)];
  if (values["async"] === true && searchId) {
    help.push(`Poll results (free): serpapi-axi archive ${searchId}`);
  } else if (searchId && values["zero-trace"] !== true) {
    help.push(`Re-read or filter for free: serpapi-axi archive ${searchId} --jq "<expr>"`);
  }
  if (help.length > 0) summary["help"] = help;

  return renderResult(summary, false);
}
