import { createSerpapiRunner, resolveSerpapiBin } from "./lib/serpapi-cli.js";
export function getCommandContext(env = process.env) {
    const bin = resolveSerpapiBin(env);
    return {
        bin,
        env,
        runner: createSerpapiRunner({ bin, env }),
    };
}
