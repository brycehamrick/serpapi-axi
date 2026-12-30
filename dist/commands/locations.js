import { AxiError } from "axi-sdk-js";
import { optionalInt, parseFlags, requireString } from "../lib/args.js";
import { asNumber, asRecordArray, asString } from "../lib/coerce.js";
import { emptyState, renderResult, stableRows } from "../lib/output.js";
import { getParamValue, parseStrictInt, splitKvPositionals } from "../lib/params.js";
import { appendGlobalCliFlags, attachDiagnostics, COMMON_FLAGS, renderJqResult, } from "./shared.js";
export const LOCATIONS_HELP = `serpapi-axi locations - find supported values for the location parameter (free, no API key)

usage:
  serpapi-axi locations <query> [--limit <1-10>] [--jq <expr>] [--json]
  serpapi-axi locations q=<query> [limit=<1-10>]

examples:
  serpapi-axi locations Austin --limit 3
  serpapi-axi locations q=Austin limit=3
  serpapi-axi locations "New York" --jq ".[0].canonical_name"

notes:
  - Free request; does not require an API key or consume search credits.
  - Pass a result's canonical_name as location=... in search.`;
export async function locationsCommand(args, ctx) {
    const { values, positionals } = parseFlags(args, "serpapi-axi locations", {
        ...COMMON_FLAGS,
        q: { type: "string" },
        query: { type: "string" },
        limit: { type: "string" },
    });
    const { params, words } = splitKvPositionals(positionals, "serpapi-axi locations");
    const flagQuery = requireString(values, "q", "serpapi-axi locations") ??
        requireString(values, "query", "serpapi-axi locations");
    const kvQuery = getParamValue(params, "q");
    const query = flagQuery ?? kvQuery ?? (words.length > 0 ? words.join(" ") : undefined);
    if (!query) {
        throw new AxiError("serpapi-axi locations: query is required", "VALIDATION_ERROR", [
            "Example: serpapi-axi locations Austin --limit 3",
        ]);
    }
    let limit = optionalInt(values, "limit", { min: 1, max: 10 });
    if (limit === undefined) {
        const kvLimit = getParamValue(params, "limit");
        if (kvLimit !== undefined) {
            limit = parseStrictInt(kvLimit, "limit", 1, 10);
        }
    }
    const cliArgs = ["locations", `q=${query}`];
    if (limit !== undefined)
        cliArgs.push(`limit=${limit}`);
    appendGlobalCliFlags(cliArgs, values, "serpapi-axi locations", { allowFields: false });
    const hasJq = values["jq"] !== undefined;
    const result = await ctx.runner({ args: cliArgs, expectJson: !hasJq });
    if (hasJq) {
        return renderJqResult(result, values["json"] === true, values);
    }
    const rows = asRecordArray(result.json);
    if (values["json"] === true) {
        return JSON.stringify(rows, null, 2);
    }
    if (rows.length === 0) {
        return emptyState(`0 locations found for "${query}"`);
    }
    const mapped = rows.map((row) => ({
        canonical_name: asString(row["canonical_name"]),
        name: asString(row["name"]),
        country_code: asString(row["country_code"]),
        target_type: asString(row["target_type"]),
        reach: asNumber(row["reach"]),
    }));
    const out = {
        query,
        count: mapped.length,
        locations: stableRows(mapped),
    };
    attachDiagnostics(out, result, values);
    const firstCanonical = asString(rows[0]?.["canonical_name"]);
    out["help"] = [
        firstCanonical
            ? `Use in search: serpapi-axi search engine=google q=coffee location="${firstCanonical}"`
            : "Pass a canonical_name as location=... in `serpapi-axi search`",
    ];
    return renderResult(out, false);
}
