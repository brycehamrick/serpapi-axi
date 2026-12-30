import { readFileSync } from "node:fs";
import { AxiError } from "axi-sdk-js";
import type { CommandContext } from "../context.js";
import { forbidExtraPositionals, parseFlags, requirePositional } from "../lib/args.js";
import { asString } from "../lib/coerce.js";
import { renderResult, type AxiRenderable } from "../lib/output.js";
import {
  appendGlobalCliFlags,
  attachDiagnostics,
  COMMON_FLAGS,
  renderJqResult,
} from "./shared.js";

export const IMAGE_HELP = `serpapi-axi image - upload an image for a Google Lens search (alias: upload-image)

usage:
  serpapi-axi image <file|-> [--jq <expr>] [--timeout <dur>] [--debug] [--json]

notes:
  - Returns an image_id valid for 10 minutes with engine=google_lens.
  - Supported formats: JPG/JPEG, PNG, WebP up to 500 KB.
  - Pass "-" as <file> to read the image bytes from standard input.
  - Free (does not consume monthly searches), but requires quota left and
    counts against the hourly limit.
  - To upload and search in one step:
    serpapi-axi search engine=google_lens --image ./photo.jpg`;

export async function imageCommand(
  args: string[],
  ctx: CommandContext,
): Promise<AxiRenderable> {
  const { values, positionals } = parseFlags(args, "serpapi-axi image", COMMON_FLAGS);
  const file = requirePositional(positionals, 0, "file", "serpapi-axi image");
  forbidExtraPositionals(positionals, 1, "serpapi-axi image");

  let stdinBuf: Buffer | undefined;
  if (file === "-") {
    stdinBuf = readFileSync(0);
    if (stdinBuf.length === 0) {
      throw new AxiError("serpapi-axi image: stdin is empty", "VALIDATION_ERROR");
    }
  }

  const cliArgs = ["image", file];
  appendGlobalCliFlags(cliArgs, values, "serpapi-axi image", { allowFields: false });

  const hasJq = values["jq"] !== undefined;
  const result = await ctx.runner({ args: cliArgs, stdin: stdinBuf, expectJson: !hasJq });
  if (hasJq) {
    return renderJqResult(result, values["json"] === true, values);
  }

  const raw =
    result.json && typeof result.json === "object" && !Array.isArray(result.json)
      ? (result.json as Record<string, unknown>)
      : {};

  if (values["json"] === true) {
    return JSON.stringify(raw, null, 2);
  }

  const imageId = asString(raw["image_id"]);
  const out: Record<string, unknown> = {
    image_id: imageId,
    expires_in: "10m",
    valid_for_engine: "google_lens",
  };
  attachDiagnostics(out, result, values);
  out["help"] = [
    imageId
      ? `Search now: serpapi-axi search engine=google_lens image_id=${imageId}`
      : "Pass the returned image_id to `serpapi-axi search engine=google_lens image_id=...`",
  ];
  return renderResult(out, false);
}
