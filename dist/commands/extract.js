import { AxiError } from "axi-sdk-js";
import { forbidExtraPositionals, oneOf, optionalInt, parseFlags, requireString, } from "../lib/args.js";
import { asNumber, asRecord, asRecordArray, asString } from "../lib/coerce.js";
import { renderResult, stableRows } from "../lib/output.js";
import { EXTRACT_MODES, EXTRACT_OUTPUT_FORMATS, getParamValue, parseKvParam, splitKvPositionals, validateHttpUrl, } from "../lib/params.js";
import { truncateText } from "../lib/truncate.js";
import { appendGlobalCliFlags, attachDiagnostics, COMMON_FLAGS, extractMetadataSummary, renderJqResult, renderTextResponse, } from "./shared.js";
export const EXTRACT_HELP = `serpapi-axi extract - extract a public web page with the Extract API (engine=extract)

usage:
  serpapi-axi extract <url> [key=value...] [flags]

examples:
  serpapi-axi extract https://example.com
  serpapi-axi extract https://example.com --output md
  serpapi-axi extract https://example.com --jq .markdown
  serpapi-axi extract https://example.com --include-tags p --fields markdown
  serpapi-axi extract https://example.com --mode map

flags:
  --mode <mode>            scrape (default), map, or crawl
  --output <fmt>           json (default), md, or html
  --include-tags <css>     comma-separated CSS selectors to keep
  --exclude-tags <css>     comma-separated CSS selectors to drop
  --no-markdown            omit markdown from JSON response
  --page-timeout <ms>      per-page fetch timeout in ms (1000-120000)
  --prefetch-delay <ms>    delay before first fetch in ms (0-10000)
  --max-pages <1-100>      for mode=crawl (default 10; 1 credit/page)
  --max-depth <0-3>        for mode=crawl (default 2)
  --include-subdomains     follow links to subdomains (map/crawl)
  --no-sitemap             skip sitemap.xml discovery (map)
  --param <key=value>      extra API parameter (repeatable)
  --fields <expr>          server-side json_restrictor filter
  --jq <expr>              local jq filter applied by serpapi-cli
  --timeout <dur>          CLI HTTP timeout (seconds or duration like 2m)
  --debug                  include request debug trace lines
  --full                   disable truncation
  --json                   print raw JSON from serpapi-cli

cost:
  - scrape and map cost 1 search credit; crawl costs 1 per extracted page.
  - Runs no JavaScript and obeys robots.txt.`;
export async function extractCommand(args, ctx) {
    const { values, positionals } = parseFlags(args, "serpapi-axi extract", {
        ...COMMON_FLAGS,
        mode: { type: "string" },
        output: { type: "string" },
        "include-tags": { type: "string" },
        "exclude-tags": { type: "string" },
        "no-markdown": { type: "boolean" },
        "page-timeout": { type: "string" },
        "prefetch-delay": { type: "string" },
        "max-pages": { type: "string" },
        "max-depth": { type: "string" },
        "include-subdomains": { type: "boolean" },
        "no-sitemap": { type: "boolean" },
        param: { type: "string", multiple: true },
    });
    const { params: posParams, words } = splitKvPositionals(positionals, "serpapi-axi extract");
    const flagParams = [];
    if (Array.isArray(values["param"])) {
        for (const entry of values["param"]) {
            flagParams.push(parseKvParam(entry, "serpapi-axi extract"));
        }
    }
    const allParams = [...posParams, ...flagParams];
    const kvUrl = getParamValue(allParams, "url");
    if (words.length > 1) {
        forbidExtraPositionals(words, 1, "serpapi-axi extract");
    }
    const rawUrl = words[0] ?? kvUrl;
    if (!rawUrl) {
        throw new AxiError("serpapi-axi extract: missing <url>", "VALIDATION_ERROR", [
            "Example: serpapi-axi extract https://example.com --output md",
        ]);
    }
    const url = validateHttpUrl(rawUrl, "serpapi-axi extract");
    const mode = oneOf(values, "mode", EXTRACT_MODES);
    const outputFlag = oneOf(values, "output", EXTRACT_OUTPUT_FORMATS);
    const outputValue = outputFlag ?? getParamValue(allParams, "output") ?? "json";
    const includeTags = requireString(values, "include-tags", "serpapi-axi extract");
    const excludeTags = requireString(values, "exclude-tags", "serpapi-axi extract");
    const pageTimeout = optionalInt(values, "page-timeout", { min: 1000, max: 120000 });
    const prefetchDelay = optionalInt(values, "prefetch-delay", { min: 0, max: 10000 });
    const maxPages = optionalInt(values, "max-pages", { min: 1, max: 100 });
    const maxDepth = optionalInt(values, "max-depth", { min: 0, max: 3 });
    const cliArgs = ["extract", url];
    for (const p of allParams) {
        if (p.key === "url")
            continue;
        if (p.key === "output" && outputFlag !== undefined)
            continue;
        if (p.key === "mode" && mode !== undefined)
            continue;
        cliArgs.push(`${p.key}=${p.value}`);
    }
    if (mode !== undefined)
        cliArgs.push(`mode=${mode}`);
    if (outputFlag !== undefined && outputFlag !== "json")
        cliArgs.push(`output=${outputFlag}`);
    if (includeTags !== undefined)
        cliArgs.push(`include_tags=${includeTags}`);
    if (excludeTags !== undefined)
        cliArgs.push(`exclude_tags=${excludeTags}`);
    if (values["no-markdown"] === true)
        cliArgs.push("include_markdown=false");
    if (pageTimeout !== undefined)
        cliArgs.push(`timeout=${pageTimeout}`);
    if (prefetchDelay !== undefined)
        cliArgs.push(`prefetch_delay=${prefetchDelay}`);
    if (maxPages !== undefined)
        cliArgs.push(`max_pages=${maxPages}`);
    if (maxDepth !== undefined)
        cliArgs.push(`max_depth=${maxDepth}`);
    if (values["include-subdomains"] === true)
        cliArgs.push("include_subdomains=true");
    if (values["no-sitemap"] === true)
        cliArgs.push("include_sitemap=false");
    appendGlobalCliFlags(cliArgs, values, "serpapi-axi extract", { allowFields: true });
    const isTextOutput = outputValue !== "json";
    const hasJq = values["jq"] !== undefined;
    const result = await ctx.runner({
        args: cliArgs,
        expectJson: !isTextOutput && !hasJq,
    });
    if (isTextOutput) {
        return renderTextResponse(result.stdout, outputValue, values["full"] === true, values["json"] === true, result, values, ["Use --output json for metadata, links, and search_id"]);
    }
    if (hasJq) {
        return renderJqResult(result, values["json"] === true, values);
    }
    const raw = asRecord(result.json) ?? {};
    if (values["json"] === true) {
        return JSON.stringify(raw, null, 2);
    }
    const full = values["full"] === true;
    const out = {};
    const meta = extractMetadataSummary(raw);
    if (meta) {
        out["search_id"] = meta["id"];
        if (meta["credits_consumed"] !== undefined) {
            out["credits_consumed"] = meta["credits_consumed"];
        }
    }
    out["url"] = asString(raw["url"]) ?? url;
    if (asString(raw["title"]))
        out["title"] = asString(raw["title"]);
    if (asString(raw["description"]))
        out["description"] = asString(raw["description"]);
    const md = asString(raw["markdown"]);
    let truncated = false;
    if (md) {
        if (full) {
            out["markdown"] = md;
        }
        else {
            const t = truncateText(md, 2000);
            out["markdown"] = t.value;
            truncated = t.truncated;
        }
    }
    const urls = asRecordArray(raw["urls"]);
    if (urls.length > 0) {
        out["urls_count"] = urls.length;
        out["urls"] = stableRows((full ? urls : urls.slice(0, 25)).map((u) => ({
            url: asString(u["url"]),
            source: asString(u["source"]),
        })));
    }
    const pages = asRecordArray(raw["pages"]);
    if (pages.length > 0) {
        out["pages_count"] = pages.length;
        out["pages"] = stableRows((full ? pages : pages.slice(0, 15)).map((p) => ({
            url: asString(p["url"]),
            depth: asNumber(p["depth"]),
            title: asString(p["title"]),
            error: asString(p["error"]),
        })));
    }
    const links = asRecordArray(raw["inline_links"]);
    if (links.length > 0)
        out["inline_links_count"] = links.length;
    attachDiagnostics(out, result, values);
    const help = [];
    if (truncated)
        help.push("Markdown truncated at 2000 chars \u2014 rerun with --full");
    const searchId = asString(meta?.["id"]);
    if (searchId) {
        help.push(`Inspect full stored payload (free): serpapi-axi archive ${searchId} --jq "<expr>"`);
    }
    if (help.length > 0)
        out["help"] = help;
    return renderResult(out, false);
}
