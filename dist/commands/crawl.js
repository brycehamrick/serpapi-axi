import { AxiError } from "axi-sdk-js";
import { forbidExtraPositionals, oneOf, optionalInt, parseFlags, requireString, } from "../lib/args.js";
import { asNumber, asRecord, asRecordArray, asString } from "../lib/coerce.js";
import { emptyState, renderResult, stableRows } from "../lib/output.js";
import { CRAWL_OUTPUT_FORMATS, getParamValue, parseKvParam, splitKvPositionals, validateHttpUrl, } from "../lib/params.js";
import { snippet } from "../lib/truncate.js";
import { appendGlobalCliFlags, attachDiagnostics, COMMON_FLAGS, extractMetadataSummary, renderJqResult, renderTextResponse, } from "./shared.js";
export const CRAWL_HELP = `serpapi-axi crawl - extract a website's pages by following links (extract mode=crawl)

usage:
  serpapi-axi crawl <url> [key=value...] [flags]

examples:
  serpapi-axi crawl https://books.toscrape.com --max-pages 5 --jq ".pages[].url"
  serpapi-axi crawl https://books.toscrape.com max_pages=3 max_depth=1
  serpapi-axi crawl https://books.toscrape.com --max-pages 2 --fields "pages[].{url,markdown}"

flags:
  --max-pages <1-100>      pages to extract including start URL (default 10)
  --max-depth <0-3>        link depth to follow; 0 = start page only (default 2)
  --include-subdomains     follow links to other subdomains
  --include-tags <css>     comma-separated CSS selectors to keep
  --exclude-tags <css>     comma-separated CSS selectors to drop
  --no-markdown            omit markdown from every page
  --page-timeout <ms>      per-page fetch timeout in ms (1000-120000)
  --output <json|md>       output format (default json)
  --param <key=value>      extra API parameter (repeatable)
  --fields <expr>          server-side json_restrictor filter
  --jq <expr>              local jq filter applied by serpapi-cli
  --timeout <dur>          CLI HTTP timeout (default 300s for crawl; 0 = none)
  --debug                  include request debug trace lines
  --full                   include markdown snippets and all pages
  --json                   print raw JSON from serpapi-cli

cost:
  - 1 search credit per successfully extracted page (default max_pages=10 can cost 10).
  - Cached and failed pages are free; search_metadata.credits_consumed reports cost.`;
export async function crawlCommand(args, ctx) {
    const { values, positionals } = parseFlags(args, "serpapi-axi crawl", {
        ...COMMON_FLAGS,
        "max-pages": { type: "string" },
        "max-depth": { type: "string" },
        "include-subdomains": { type: "boolean" },
        "include-tags": { type: "string" },
        "exclude-tags": { type: "string" },
        "no-markdown": { type: "boolean" },
        "page-timeout": { type: "string" },
        output: { type: "string" },
        param: { type: "string", multiple: true },
    });
    const { params: posParams, words } = splitKvPositionals(positionals, "serpapi-axi crawl");
    const flagParams = [];
    if (Array.isArray(values["param"])) {
        for (const entry of values["param"]) {
            flagParams.push(parseKvParam(entry, "serpapi-axi crawl"));
        }
    }
    const allParams = [...posParams, ...flagParams];
    forbidExtraPositionals(words, 1, "serpapi-axi crawl");
    const rawUrl = words[0] ?? getParamValue(allParams, "url");
    if (!rawUrl) {
        throw new AxiError("serpapi-axi crawl: missing <url>", "VALIDATION_ERROR", [
            "Example: serpapi-axi crawl https://example.com --max-pages 3",
        ]);
    }
    const url = validateHttpUrl(rawUrl, "serpapi-axi crawl");
    const maxPages = optionalInt(values, "max-pages", { min: 1, max: 100 });
    const maxDepth = optionalInt(values, "max-depth", { min: 0, max: 3 });
    const includeTags = requireString(values, "include-tags", "serpapi-axi crawl");
    const excludeTags = requireString(values, "exclude-tags", "serpapi-axi crawl");
    const pageTimeout = optionalInt(values, "page-timeout", { min: 1000, max: 120000 });
    const outputFlag = oneOf(values, "output", CRAWL_OUTPUT_FORMATS);
    const outputValue = outputFlag ?? getParamValue(allParams, "output") ?? "json";
    const cliArgs = ["crawl", url];
    for (const p of allParams) {
        if (p.key === "url")
            continue;
        if (p.key === "output" && outputFlag !== undefined)
            continue;
        cliArgs.push(`${p.key}=${p.value}`);
    }
    if (maxPages !== undefined)
        cliArgs.push(`max_pages=${maxPages}`);
    if (maxDepth !== undefined)
        cliArgs.push(`max_depth=${maxDepth}`);
    if (values["include-subdomains"] === true)
        cliArgs.push("include_subdomains=true");
    if (includeTags !== undefined)
        cliArgs.push(`include_tags=${includeTags}`);
    if (excludeTags !== undefined)
        cliArgs.push(`exclude_tags=${excludeTags}`);
    if (values["no-markdown"] === true)
        cliArgs.push("include_markdown=false");
    if (pageTimeout !== undefined)
        cliArgs.push(`timeout=${pageTimeout}`);
    if (outputFlag !== undefined && outputFlag !== "json")
        cliArgs.push(`output=${outputFlag}`);
    appendGlobalCliFlags(cliArgs, values, "serpapi-axi crawl", { allowFields: true });
    const isTextOutput = outputValue !== "json";
    const hasJq = values["jq"] !== undefined;
    const result = await ctx.runner({
        args: cliArgs,
        expectJson: !isTextOutput && !hasJq,
    });
    if (isTextOutput) {
        return renderTextResponse(result.stdout, outputValue, values["full"] === true, values["json"] === true, result, values, ["Use --output json to inspect credits_consumed, depths, and page errors"]);
    }
    if (hasJq) {
        return renderJqResult(result, values["json"] === true, values);
    }
    const raw = asRecord(result.json) ?? {};
    if (values["json"] === true) {
        return JSON.stringify(raw, null, 2);
    }
    const pages = asRecordArray(raw["pages"]);
    if (pages.length === 0) {
        return emptyState(`0 pages crawled for ${url}`);
    }
    const full = values["full"] === true;
    const failedCount = pages.filter((p) => asString(p["error"]) !== undefined).length;
    const meta = extractMetadataSummary(raw);
    const out = {
        url,
        search_id: meta?.["id"],
        credits_consumed: meta?.["credits_consumed"],
        pages_count: pages.length,
        failed_count: failedCount,
        pages: stableRows((full ? pages : pages.slice(0, 20)).map((p) => {
            const md = asString(p["markdown"]);
            return {
                url: asString(p["url"]),
                depth: asNumber(p["depth"]),
                title: asString(p["title"]),
                markdown_chars: md ? md.length : 0,
                preview: full ? md : snippet(md, 100),
                error: asString(p["error"]),
            };
        })),
    };
    attachDiagnostics(out, result, values);
    const help = [];
    if (!full && pages.length > 20) {
        help.push(`Showing 20 of ${pages.length} pages \u2014 rerun with --full for all`);
    }
    const searchId = asString(meta?.["id"]);
    if (searchId) {
        help.push(`Read full crawled pages (free): serpapi-axi archive ${searchId} --jq ".pages[]"`);
    }
    if (help.length > 0)
        out["help"] = help;
    return renderResult(out, false);
}
