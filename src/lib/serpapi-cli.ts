import { spawn } from "node:child_process";
import { AxiError } from "axi-sdk-js";

/**
 * The ONLY module in serpapi-axi that spawns the `serpapi` binary.
 *
 * Uses `spawn` with `shell: false` so arguments are never interpreted by a
 * shell. Parses serpapi-cli's JSON-lines stderr ({error}, {warning}, {debug})
 * and maps documented exit codes / HTTP statuses to structured AXI errors with
 * secret redaction.
 */

export interface SerpapiCliOptions {
  /** Override binary path (default: SERPAPI_CLI_BIN or "serpapi"). */
  bin?: string;
  /** Environment variables to pass to the child process. */
  env?: NodeJS.ProcessEnv;
  /** Additional secret strings to redact from output/errors. */
  secrets?: string[];
}

export interface SerpapiExecInput {
  args: string[];
  stdin?: Buffer | string;
  expectJson?: boolean;
}

export interface SerpapiExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  json?: unknown;
  warnings: string[];
  debugLines: Record<string, unknown>[];
}

export type SerpapiRunner = (input: SerpapiExecInput) => Promise<SerpapiExecResult>;

const INSTALL_HELP = [
  "Install serpapi-cli via Homebrew: `brew install serpapi/tap/serpapi`",
  "Or see official installation docs: https://serpapi.com/integrations/cli",
  "Then authenticate with `serpapi login` or set SERPAPI_KEY",
];

export function resolveSerpapiBin(env: NodeJS.ProcessEnv = process.env): string {
  const override = env["SERPAPI_CLI_BIN"]?.trim();
  return override && override.length > 0 ? override : "serpapi";
}

export function collectSecrets(env: NodeJS.ProcessEnv = process.env, extra: string[] = []): string[] {
  const out: string[] = [];
  for (const candidate of [env["SERPAPI_KEY"], env["SERPAPI_API_KEY"], ...extra]) {
    if (typeof candidate === "string" && candidate.trim().length >= 8) {
      out.push(candidate.trim());
    }
  }
  return out;
}

/**
 * Redact known API key values and `api_key=...` query parameters from any text
 * before it reaches stdout, stderr, or an AxiError message.
 */
export function redact(text: string, secrets: string[] = []): string {
  let out = text.replace(/([?&]api_key=)[^&\s"']+/gi, "$1[REDACTED]");
  out = out.replace(/(\bapi_key["']?\s*[:=]\s*["']?)[^&\s"',}]+/gi, "$1[REDACTED]");
  for (const secret of secrets) {
    if (secret.length > 0 && out.includes(secret)) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  return out;
}

interface ParsedStderr {
  error?: { code?: string; message?: string; status?: number };
  warnings: string[];
  debugLines: Record<string, unknown>[];
  otherLines: string[];
}

export function parseStderr(raw: string, secrets: string[] = []): ParsedStderr {
  const warnings: string[] = [];
  const debugLines: Record<string, unknown>[] = [];
  const otherLines: string[] = [];
  let error: ParsedStderr["error"];

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (obj["error"] && typeof obj["error"] === "object" && !Array.isArray(obj["error"])) {
          const e = obj["error"] as Record<string, unknown>;
          error = {
            code: typeof e["code"] === "string" ? e["code"] : undefined,
            message: typeof e["message"] === "string" ? redact(e["message"], secrets) : undefined,
            status: typeof e["status"] === "number" ? e["status"] : undefined,
          };
          continue;
        }
        if (obj["warning"] && typeof obj["warning"] === "object" && !Array.isArray(obj["warning"])) {
          const w = obj["warning"] as Record<string, unknown>;
          if (typeof w["message"] === "string") {
            warnings.push(redact(w["message"], secrets));
            continue;
          }
        }
        if (obj["debug"] && typeof obj["debug"] === "object" && !Array.isArray(obj["debug"])) {
          debugLines.push(obj["debug"] as Record<string, unknown>);
          continue;
        }
      }
    } catch {
      // Plain text line (e.g., terminal debug or unexpected stderr).
    }
    otherLines.push(redact(trimmed, secrets));
  }

  return { error, warnings, debugLines, otherLines };
}

function mapSerpapiError(
  exitCode: number,
  parsed: ParsedStderr,
  secrets: string[],
): AxiError {
  const status = parsed.error?.status;
  const rawCode = parsed.error?.code;
  const detail =
    parsed.error?.message ??
    (parsed.otherLines.length > 0 ? parsed.otherLines.join(" ") : undefined) ??
    `serpapi exited with status ${exitCode}`;
  const message = redact(status !== undefined ? `${detail} (HTTP ${status})` : detail, secrets);

  if (exitCode === 130 || rawCode === "interrupted") {
    return new AxiError(message, "INTERRUPTED", [
      "The command was interrupted before completion",
    ]);
  }
  if (exitCode === 2 || rawCode === "usage_error") {
    return new AxiError(message, "VALIDATION_ERROR", [
      "Fix the command arguments or flags and retry",
    ]);
  }
  if (status === 401 || status === 403) {
    return new AxiError(message, "AUTH_ERROR", [
      "Check your API key with `serpapi-axi account`",
      "Run `serpapi login` or set SERPAPI_KEY (https://serpapi.com/manage-api-key)",
    ]);
  }
  if (status === 429) {
    return new AxiError(message, "RATE_LIMIT", [
      "Check quota and hourly limits with `serpapi-axi account`",
      "Wait before retrying or reduce --max-pages / max_pages",
    ]);
  }
  if (status === 400) {
    return new AxiError(message, "VALIDATION_ERROR", [
      "Verify engine name and parameters at https://serpapi.com/search-engine-apis",
    ]);
  }
  if (rawCode === "network_error") {
    return new AxiError(message, "NETWORK_ERROR", [
      "Check network connectivity or raise --timeout (e.g. --timeout 120)",
    ]);
  }
  return new AxiError(message, "API_ERROR", [
    "Run with --debug to inspect request timing and response headers",
  ]);
}

function executeProcess(
  bin: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  stdin?: Buffer | string,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, {
      env,
      shell: false,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];

    child.stdout.on("data", (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => stderrChunks.push(chunk));

    child.on("error", (err: NodeJS.ErrnoException) => {
      reject(err);
    });

    child.on("close", (code, signal) => {
      const exitCode = code ?? (signal === "SIGINT" || signal === "SIGTERM" ? 130 : 1);
      resolve({
        exitCode,
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8"),
      });
    });

    if (stdin !== undefined) {
      child.stdin.write(stdin);
    }
    child.stdin.end();
  });
}

export function createSerpapiRunner(options: SerpapiCliOptions = {}): SerpapiRunner {
  const env = options.env ?? process.env;
  const bin = options.bin ?? resolveSerpapiBin(env);
  const secrets = collectSecrets(env, options.secrets);

  return async (input: SerpapiExecInput): Promise<SerpapiExecResult> => {
    let raw: { exitCode: number; stdout: string; stderr: string };
    try {
      raw = await executeProcess(bin, input.args, env, input.stdin);
    } catch (error) {
      const err = error as NodeJS.ErrnoException;
      if (err.code === "ENOENT") {
        throw new AxiError(
          `serpapi CLI binary "${bin}" was not found on PATH`,
          "NOT_INSTALLED",
          INSTALL_HELP,
        );
      }
      throw new AxiError(
        redact(`Failed to run "${bin}": ${err.message}`, secrets),
        "INTERNAL_ERROR",
      );
    }

    const parsedStderr = parseStderr(raw.stderr, secrets);

    if (raw.exitCode !== 0) {
      throw mapSerpapiError(raw.exitCode, parsedStderr, secrets);
    }

    const stdout = redact(raw.stdout, secrets);
    let json: unknown;
    if (input.expectJson !== false) {
      const trimmed = stdout.trim();
      if (trimmed.length > 0) {
        try {
          json = JSON.parse(trimmed);
        } catch {
          throw new AxiError(
            "serpapi returned unexpected non-JSON output",
            "API_ERROR",
            ["Try passing --json or check if output=md/html/plain/csv was requested"],
          );
        }
      }
    }

    return {
      exitCode: raw.exitCode,
      stdout,
      stderr: redact(raw.stderr, secrets),
      json,
      warnings: parsedStderr.warnings,
      debugLines: parsedStderr.debugLines,
    };
  };
}
