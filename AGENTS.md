# AGENTS.md

Developer guidance for working in `serpapi-axi`.

## Architecture

- Pure Node.js (>= 20) ESM TypeScript wrapper around the official `serpapi-cli` binary.
- Single runtime dependency: `axi-sdk-js`.
- `src/lib/serpapi-cli.ts` is the ONLY file that spawns `serpapi` (via `spawn` with `shell: false`).
- No `fetch()` calls, no embedded API keys, no proprietary config.
- `dist/` is compiled by `npm run build` (`tsc`) and committed so the repo runs cleanly directly from git.

## Conventions

- All commands validate flags and URLs locally BEFORE spawning `serpapi-cli`.
- Exit code 2 is strictly for `VALIDATION_ERROR` (missing required arg, invalid flag, missing `--confirm`).
- State-changing command (`login`) requires `--confirm`.
- Never pass `--api-key` or `api_key=` in argv; redact `SERPAPI_KEY`, `SERPAPI_API_KEY`, and `api_key=...` everywhere.
- List outputs pass rows through `stableRows()` so TOON keeps compact tabular formatting.
- Large text/markdown outputs truncate with size hints and support `--full`.
- Keep `skills/serpapi-axi/SKILL.md` in sync with `COMMAND_NAMES`; never add a root `SKILL.md`.

## Verification

```bash
npm run typecheck
npm test
npm run skill:check
npx -y skills@latest add . --list
```
