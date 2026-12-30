import type { CommandContext } from "../src/context.js";
import type { SerpapiExecInput, SerpapiExecResult } from "../src/lib/serpapi-cli.js";

export interface MockCall {
  input: SerpapiExecInput;
}

export function createMockContext(
  handler: (input: SerpapiExecInput) => SerpapiExecResult | Promise<SerpapiExecResult>,
): { ctx: CommandContext; calls: MockCall[] } {
  const calls: MockCall[] = [];
  const ctx: CommandContext = {
    bin: "serpapi",
    env: {},
    runner: async (input) => {
      calls.push({ input });
      return handler(input);
    },
  };
  return { ctx, calls };
}

export function okJson(json: unknown, warnings: string[] = []): SerpapiExecResult {
  return {
    exitCode: 0,
    stdout: JSON.stringify(json, null, 2),
    stderr: "",
    json,
    warnings,
    debugLines: [],
  };
}

export function okText(stdout: string, warnings: string[] = []): SerpapiExecResult {
  return {
    exitCode: 0,
    stdout,
    stderr: "",
    warnings,
    debugLines: [],
  };
}
