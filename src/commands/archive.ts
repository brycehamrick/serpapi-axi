import type { CommandContext } from "../context.js";
import {
  forbidExtraPositionals,
  oneOf,
  parseFlags,
  requirePositional,
} from "../lib/args.js";
import { asRecord } from "../lib/coerce.js";
import { renderResult, type AxiRenderable } from "../lib/output.js";
import {
  ARCHIVE_OUTPUT_FORMATS,
  getParamValue,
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

export const ARCHIVE_HELP = `serpapi-axi archive - fetch an earlier search by search_metadata.id (free)

usage:
  serpapi-axi archive <search_id> [--output <json|md|html|plain|csv>] [--jq <expr>] [--timeout <dur>] [--full] [--json]
  serpapi-axi archive <search_id> [output=FORMAT]

examples:
  serpapi-axi archive 6a2b3c4d5e6f7a8b9c0d1e2f
  serpapi-axi archive 6a2b3c4d5e6f7a8b9c0d1e2f --output md
  serpapi-axi archive 6a2b3c4d5e6f7a8b9c0d1e2f --jq ".organic_results[0]"

notes:
  - Free request; does not consume search credits.
  - Also used to collect results of async=true searches (poll until status is Success).`;

export async function archiveCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi archive", {
    ...COMMON_FLAGS,
    output: { type: "string" },
  });

  const id = requirePositional(positionals, 0, "search_id", "serpapi-axi archive");
  const { params, words } = splitKvPositionals(positionals.slice(1), "serpapi-axi archive");
  forbidExtraPositionals(words, 0, "serpapi-axi archive");

  const flagOutput = oneOf(values, "output", ARCHIVE_OUTPUT_FORMATS);
  const kvOutput = getParamValue(params, "output");
  const outputFormat = flagOutput ?? kvOutput ?? "json";
  const isTextOutput = outputFormat !== "json";
  const hasJq = values["jq"] !== undefined;

  const cliArgs = ["archive", id];
  for (const p of params) {
    if (p.key === "output" && flagOutput !== undefined) continue;
    cliArgs.push(`${p.key}=${p.value}`);
  }
  if (flagOutput !== undefined && flagOutput !== "json") {
    cliArgs.push(`output=${flagOutput}`);
  }
  appendGlobalCliFlags(cliArgs, values, "serpapi-axi archive", { allowFields: false });

  const result = await ctx.runner({
    args: cliArgs,
    expectJson: !isTextOutput && !hasJq,
  });

  if (isTextOutput) {
    return renderTextResponse(
      result.stdout,
      outputFormat,
      values["full"] === true,
      values["json"] === true,
      result,
      values,
      [`Rerun with --output json --jq "<expr>" to extract structured fields (free)`],
    );
  }

  if (hasJq) {
    return renderJqResult(result, values["json"] === true, values);
  }

  const raw = asRecord(result.json) ?? {};
  if (values["json"] === true) {
    return JSON.stringify(raw, null, 2);
  }

  const { summary, truncatedCount } = summarizeSearchPayload(raw, {
    full: values["full"] === true,
    rowLimit: 10,
  });
  attachDiagnostics(summary, result, values);
  const help = [
    ...truncationHint(truncatedCount),
    `Filter without extra credits: serpapi-axi archive ${id} --jq ".organic_results[].link"`,
  ];
  summary["help"] = help;
  return renderResult(summary, false);
}
