import { AxiError } from "axi-sdk-js";
import { requireString } from "../lib/args.js";
import { asNumber, asRecord, asRecordArray, asString } from "../lib/coerce.js";
import { stableRows } from "../lib/output.js";
import { validateTimeout } from "../lib/params.js";
import { snippet, truncateText } from "../lib/truncate.js";
/** Common output & execution flags shared by API-backed commands. */
export const COMMON_FLAGS = {
    json: { type: "boolean" },
    full: { type: "boolean" },
    fields: { type: "string" },
    jq: { type: "string" },
    timeout: { type: "string" },
    debug: { type: "boolean" },
};
export const GLOBAL_FLAGS_HELP = `common flags:
  --fields <expr>   server-side json_restrictor filter (search/extract/map/crawl)
  --jq <expr>       local jq filter applied by serpapi-cli
  --timeout <dur>   HTTP timeout in seconds (e.g. 120) or duration (e.g. 2m); 0 = none
  --debug           include request debug trace lines from serpapi-cli
  --full            disable truncation and default row limits
  --json            print raw JSON from serpapi-cli`;
export function appendGlobalCliFlags(args, values, commandPath, opts = {}) {
    const fields = requireString(values, "fields", commandPath);
    if (fields !== undefined) {
        if (opts.allowFields === false) {
            throw new AxiError(`${commandPath}: --fields is only supported by search, extract, map, and crawl`, "VALIDATION_ERROR", ["Use --jq to filter this command's JSON output instead"]);
        }
        args.push("--fields", fields);
    }
    const jq = requireString(values, "jq", commandPath);
    if (jq !== undefined)
        args.push("--jq", jq);
    const timeout = requireString(values, "timeout", commandPath);
    if (timeout !== undefined)
        args.push("--timeout", validateTimeout(timeout, commandPath));
    if (values["debug"] === true)
        args.push("--debug");
}
export function attachDiagnostics(out, result, values) {
    if (result.warnings.length > 0) {
        out["warnings"] = result.warnings;
    }
    if (values["debug"] === true && result.debugLines.length > 0) {
        out["debug"] = result.debugLines;
    }
}
export function extractMetadataSummary(payload) {
    const meta = asRecord(payload["search_metadata"]);
    if (!meta)
        return undefined;
    const summary = {};
    const id = asString(meta["id"]);
    if (id)
        summary["id"] = id;
    const status = asString(meta["status"]);
    if (status)
        summary["status"] = status;
    const totalTime = asNumber(meta["total_time_taken"]);
    if (totalTime !== undefined)
        summary["time_s"] = totalTime;
    const credits = asNumber(meta["credits_consumed"]);
    if (credits !== undefined)
        summary["credits_consumed"] = credits;
    const createdAt = asString(meta["created_at"]);
    if (createdAt)
        summary["created_at"] = createdAt;
    return Object.keys(summary).length > 0 ? summary : undefined;
}
/**
 * Render non-JSON output (md/html/plain/csv) with AXI truncation and --full.
 */
export function renderTextResponse(stdout, format, full, json, result, values, help) {
    if (json) {
        return JSON.stringify({
            format,
            content: stdout,
            ...(result.warnings.length > 0 ? { warnings: result.warnings } : {}),
            ...(values["debug"] === true && result.debugLines.length > 0
                ? { debug: result.debugLines }
                : {}),
        }, null, 2);
    }
    if (full) {
        return stdout;
    }
    const truncated = truncateText(stdout, 4000);
    const out = {
        format,
        chars: truncated.totalChars,
        content: truncated.value,
    };
    attachDiagnostics(out, result, values);
    const finalHelp = truncated.truncated
        ? [`Content truncated at 4000 chars \u2014 rerun with --full`, ...help]
        : help;
    if (finalHelp.length > 0)
        out["help"] = finalHelp;
    return out;
}
/**
 * Render a raw --jq result cleanly without breaking on scalars/arrays.
 */
export function renderJqResult(result, json, values) {
    const raw = result.stdout.trim();
    if (json)
        return raw;
    if (result.json !== undefined && typeof result.json === "object" && result.json !== null && !Array.isArray(result.json)) {
        const out = { ...result.json };
        attachDiagnostics(out, result, values);
        return out;
    }
    return raw;
}
/**
 * Summarize a search/archive JSON payload into compact AXI-friendly fields
 * while preserving search_metadata.id so agents can re-read via free archive.
 */
export function summarizeSearchPayload(payload, opts) {
    const summary = {};
    let truncatedCount = 0;
    const maxRows = opts.full ? Number.MAX_SAFE_INTEGER : (opts.rowLimit ?? 10);
    const meta = extractMetadataSummary(payload);
    const searchId = asString(meta?.["id"]);
    if (meta) {
        summary["search_id"] = meta["id"];
        summary["status"] = meta["status"];
        if (meta["time_s"] !== undefined)
            summary["time_s"] = meta["time_s"];
        if (meta["credits_consumed"] !== undefined) {
            summary["credits_consumed"] = meta["credits_consumed"];
        }
    }
    const searchParams = asRecord(payload["search_parameters"]);
    if (searchParams) {
        if (asString(searchParams["engine"]))
            summary["engine"] = asString(searchParams["engine"]);
        const query = asString(searchParams["q"]) ??
            asString(searchParams["search_query"]) ??
            asString(searchParams["query"]) ??
            asString(searchParams["k"]) ??
            asString(searchParams["_nkw"]) ??
            asString(searchParams["p"]) ??
            asString(searchParams["text"]);
        if (query)
            summary["query"] = query;
    }
    const info = asRecord(payload["search_information"]);
    if (info) {
        const total = asNumber(info["total_results"]);
        if (total !== undefined)
            summary["total_results"] = total;
    }
    const errorText = asString(payload["error"]);
    if (errorText) {
        summary["error"] = errorText;
    }
    const answerBox = asRecord(payload["answer_box"]);
    if (answerBox) {
        const abText = asString(answerBox["answer"]) ??
            asString(answerBox["snippet"]) ??
            asString(answerBox["title"]);
        if (abText) {
            summary["answer"] = opts.full ? abText : snippet(abText, 240);
        }
    }
    const primaryArrays = [
        {
            key: "organic_results",
            label: "organic_results",
            mapper: (r) => ({
                position: asNumber(r["position"]),
                title: asString(r["title"]),
                link: asString(r["link"]),
                snippet: opts.full ? asString(r["snippet"]) : snippet(asString(r["snippet"]), 160),
            }),
        },
        {
            key: "video_results",
            label: "video_results",
            mapper: (r) => ({
                position: asNumber(r["position_on_page"] ?? r["position"]),
                title: asString(r["title"]),
                channel: asString(asRecord(r["channel"])?.["name"] ?? r["channel"]),
                link: asString(r["link"]),
                length: asString(r["length"]),
            }),
        },
        {
            key: "local_results",
            label: "local_results",
            mapper: (r) => ({
                position: asNumber(r["position"]),
                title: asString(r["title"]),
                rating: asNumber(r["rating"]),
                reviews: asNumber(r["reviews"]),
                address: asString(r["address"]),
            }),
        },
        {
            key: "news_results",
            label: "news_results",
            mapper: (r) => ({
                position: asNumber(r["position"]),
                title: asString(r["title"]),
                source: asString(asRecord(r["source"])?.["name"] ?? r["source"]),
                date: asString(r["date"]),
                link: asString(r["link"]),
            }),
        },
        {
            key: "shopping_results",
            label: "shopping_results",
            mapper: (r) => ({
                position: asNumber(r["position"]),
                title: asString(r["title"]),
                price: asString(r["price"]),
                source: asString(r["source"]),
                link: asString(r["link"]),
            }),
        },
        {
            key: "images_results",
            label: "images_results",
            mapper: (r) => ({
                position: asNumber(r["position"]),
                title: asString(r["title"]),
                source: asString(r["source"]),
                link: asString(r["link"]),
            }),
        },
        {
            key: "visual_matches",
            label: "visual_matches",
            mapper: (r) => ({
                position: asNumber(r["position"]),
                title: asString(r["title"]),
                source: asString(r["source"]),
                link: asString(r["link"]),
            }),
        },
    ];
    let matchedAnyArray = false;
    for (const spec of primaryArrays) {
        const arr = asRecordArray(payload[spec.key]);
        if (arr.length === 0)
            continue;
        matchedAnyArray = true;
        const shown = arr.slice(0, maxRows).map(spec.mapper);
        summary[`${spec.label}_count`] = arr.length;
        summary[spec.label] = stableRows(shown);
        if (arr.length > maxRows) {
            truncatedCount += arr.length - maxRows;
        }
    }
    // Fallback for other engines or --fields filtered payloads: include top-level keys overview.
    const otherKeys = Object.keys(payload).filter((k) => k !== "search_metadata" &&
        k !== "search_parameters" &&
        k !== "search_information" &&
        k !== "error" &&
        k !== "answer_box" &&
        !primaryArrays.some((spec) => spec.key === k));
    if (!matchedAnyArray && otherKeys.length > 0) {
        summary["keys"] = otherKeys;
        if (opts.full) {
            for (const k of otherKeys) {
                summary[k] = payload[k];
            }
        }
        else {
            for (const k of otherKeys) {
                const val = payload[k];
                if (typeof val === "string") {
                    const t = truncateText(val, 400);
                    summary[k] = t.value;
                    if (t.truncated)
                        truncatedCount += 1;
                }
                else if (Array.isArray(val)) {
                    summary[`${k}_count`] = val.length;
                    summary[k] = val.slice(0, 3);
                    if (val.length > 3)
                        truncatedCount += val.length - 3;
                }
                else {
                    summary[k] = val;
                }
            }
        }
    }
    return { summary, truncatedCount, searchId };
}
