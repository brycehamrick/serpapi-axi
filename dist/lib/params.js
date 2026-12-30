import { AxiError } from "axi-sdk-js";
/**
 * Shared parameter parsing and local validation for serpapi-cli key=value
 * arguments (AXI principle 6: fail before spawning the CLI / spending quota).
 */
export const SEARCH_OUTPUT_FORMATS = ["json", "md", "html", "plain", "csv"];
export const EXTRACT_MODES = ["scrape", "map", "crawl"];
export const EXTRACT_OUTPUT_FORMATS = ["json", "md", "html"];
export const CRAWL_OUTPUT_FORMATS = ["json", "md"];
export const MAP_OUTPUT_FORMATS = ["json", "md"];
export const ARCHIVE_OUTPUT_FORMATS = ["json", "md", "html", "plain", "csv"];
export function validateHttpUrl(raw, commandPath) {
    let parsed;
    try {
        parsed = new URL(raw);
    }
    catch {
        throw new AxiError(`${commandPath}: invalid URL "${raw}" (must be an absolute http or https URL)`, "VALIDATION_ERROR", [`Example: ${commandPath} https://example.com`]);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        throw new AxiError(`${commandPath}: unsupported URL protocol "${parsed.protocol}" (only http and https are allowed)`, "VALIDATION_ERROR");
    }
    return raw;
}
export function validateTimeout(raw, commandPath) {
    const trimmed = raw.trim();
    if (!/^(?:\d+|\d+(?:\.\d+)?(?:ns|us|µs|ms|s|m|h))$/.test(trimmed)) {
        throw new AxiError(`${commandPath}: invalid --timeout "${raw}" (use seconds like 120, a duration like 2m, or 0)`, "VALIDATION_ERROR");
    }
    return trimmed;
}
/**
 * Validate a repeatable --param key=value entry. Rejects missing "=" or empty
 * keys, and blocks api_key= so secrets do not travel through command args.
 */
export function parseKvParam(raw, commandPath) {
    const eq = raw.indexOf("=");
    if (eq <= 0) {
        throw new AxiError(`${commandPath}: invalid parameter "${raw}" (expected key=value)`, "VALIDATION_ERROR");
    }
    const key = raw.slice(0, eq).trim();
    const value = raw.slice(eq + 1);
    if (key.length === 0) {
        throw new AxiError(`${commandPath}: parameter key cannot be empty in "${raw}"`, "VALIDATION_ERROR");
    }
    if (key === "api_key") {
        throw new AxiError(`${commandPath}: do not pass api_key= in arguments (it leaks into ps/history)`, "VALIDATION_ERROR", ["Run `serpapi login` or set the SERPAPI_KEY environment variable instead"]);
    }
    return { key, value };
}
/**
 * Split positional arguments into key=value pairs and bare words.
 */
export function splitKvPositionals(positionals, commandPath) {
    const params = [];
    const words = [];
    for (const item of positionals) {
        const eq = item.indexOf("=");
        if (eq > 0) {
            params.push(parseKvParam(item, commandPath));
        }
        else {
            words.push(item);
        }
    }
    return { params, words };
}
export function getParamValue(params, key) {
    for (let i = params.length - 1; i >= 0; i--) {
        if (params[i]?.key === key)
            return params[i]?.value;
    }
    return undefined;
}
export function hasParam(params, key) {
    return params.some((p) => p.key === key);
}
export function formatKv(key, value) {
    return `${key}=${value}`;
}
export function parseStrictInt(raw, label, min, max) {
    if (!/^\d+$/.test(raw.trim())) {
        throw new AxiError(`${label} requires an integer, got: ${raw}`, "VALIDATION_ERROR");
    }
    const n = Number(raw.trim());
    if (n < min || n > max) {
        throw new AxiError(`${label} must be between ${min} and ${max}, got: ${n}`, "VALIDATION_ERROR");
    }
    return n;
}
