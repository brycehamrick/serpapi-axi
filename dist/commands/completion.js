import { AxiError } from "axi-sdk-js";
import { forbidExtraPositionals, parseFlags, requirePositional } from "../lib/args.js";
const SHELLS = ["bash", "zsh", "fish", "powershell"];
export const COMPLETION_HELP = `serpapi-axi completion - generate shell autocompletion script via serpapi-cli

usage:
  serpapi-axi completion <bash|zsh|fish|powershell>`;
export async function completionCommand(args, ctx) {
    const { positionals } = parseFlags(args, "serpapi-axi completion", {});
    const shell = requirePositional(positionals, 0, "bash|zsh|fish|powershell", "serpapi-axi completion");
    forbidExtraPositionals(positionals, 1, "serpapi-axi completion");
    if (!SHELLS.includes(shell)) {
        throw new AxiError(`serpapi-axi completion: unsupported shell "${shell}" (must be one of: ${SHELLS.join(", ")})`, "VALIDATION_ERROR");
    }
    const res = await ctx.runner({ args: ["completion", shell], expectJson: false });
    return res.stdout;
}
