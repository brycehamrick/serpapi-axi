import { createSerpapiRunner, resolveSerpapiBin, type SerpapiRunner } from "./lib/serpapi-cli.js";

export interface CommandContext {
  bin: string;
  env: NodeJS.ProcessEnv;
  runner: SerpapiRunner;
}

export function getCommandContext(env: NodeJS.ProcessEnv = process.env): CommandContext {
  const bin = resolveSerpapiBin(env);
  return {
    bin,
    env,
    runner: createSerpapiRunner({ bin, env }),
  };
}
