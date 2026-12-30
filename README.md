# serpapi-axi

An [AXI](https://axi.md/)-compliant Node.js CLI wrapper around the official [`serpapi-cli`](https://serpapi.com/integrations/cli). Designed for AI agents and scripts: compact TOON output by default, pre-computed counts and cost metadata (`search_id`, `credits_consumed`), automatic truncation with `--full`, structured errors with recovery hints, and `help[]` next steps pointing to free follow-ups like `archive`.

## Prerequisites

1. **Node.js >= 20**
2. **Official `serpapi-cli`** installed and on your `PATH`:
   ```bash
   brew install serpapi/tap/serpapi
   ```
   See the [official SerpApi CLI documentation](https://serpapi.com/integrations/cli) for other installation methods.
3. **SerpApi API key** configured via `serpapi login` (recommended for local use):
   ```bash
   serpapi login
   ```
   Or set `SERPAPI_KEY` (or `SERPAPI_API_KEY`) in your environment for CI/agent runs.

## Installation

Install the npm package globally:

```bash
npm install -g serpapi-axi
```

Install the companion agent skill:

```bash
npx -y skills@latest add brycehamrick/serpapi-axi --skill serpapi-axi -g
```

## Quick Start

```bash
# Live CLI + account status (free)
serpapi-axi

# Check account quota and hourly limits (free)
serpapi-axi account

# Look up canonical location names (free, no API key required)
serpapi-axi locations Austin --limit 3

# Run a search across any SerpApi engine
serpapi-axi search engine=google q=coffee --fields "organic_results[].{title, link}"

# Re-read or filter a stored search without spending credits (free)
serpapi-axi archive <search_id> --jq ".organic_results[].link"

# Extract a web page as Markdown
serpapi-axi extract https://example.com --output md

# List a website's URLs
serpapi-axi map https://books.toscrape.com

# Crawl linked pages (costs 1 credit per extracted page)
serpapi-axi crawl https://books.toscrape.com --max-pages 3 --max-depth 1
```

## Commands

| Command | Cost | Description |
| --- | --- | --- |
| `serpapi-axi` | Free | Home view: wrapper & CLI versions, plan, searches left, next steps |
| `account` | Free | Show plan name, monthly usage, searches left, and hourly rate limit |
| `archive <search_id>` | Free | Fetch an earlier search (or poll an `async=true` search) by `search_metadata.id` |
| `locations <query>` | Free (no key) | Find canonical `location=` values (`--limit 1-10`) |
| `image <file\|->` | Free (hourly limit) | Upload JPG/PNG/WebP (<= 500 KB) for `engine=google_lens` (alias: `upload-image`) |
| `search ...` | 1 credit / page | Run a search with any SerpApi engine |
| `extract <url>` | 1 credit (`crawl`: 1/page) | Extract a public web page via `engine=extract` |
| `map <url>` | 1 credit | List a website's URLs (`extract mode=map`) |
| `crawl <url>` | 1 credit / page | Crawl and extract linked pages (`extract mode=crawl`) |
| `login --stdin --confirm` | Free (writes config) | Non-interactive API key login via stdin |
| `completion <shell>` | Free | Generate `bash`, `zsh`, `fish`, or `powershell` autocompletion script |
| `version` | Free | Print both `serpapi-axi` and `serpapi-cli` versions |
| `raw <subcommand> [args...]` | Depends | Pass-through escape hatch to the underlying `serpapi` binary |

### Common Flags

| Flag | Description |
| --- | --- |
| `--fields <expr>` | Server-side `json_restrictor` filter (`search`, `extract`, `map`, `crawl`) |
| `--jq <expr>` | Local `jq` filter applied by `serpapi-cli` |
| `--timeout <dur>` | HTTP timeout in seconds (e.g. `120`) or duration (e.g. `2m`); `0` waits indefinitely |
| `--debug` | Include request debug trace lines from `serpapi-cli` |
| `--full` | Disable text truncation and default row caps |
| `--json` | Output raw JSON instead of compact TOON |
| `--help` | Show command reference |

### `search`

```bash
serpapi-axi search engine=<engine> [q=<query> | words...] [key=value...] [flags]
serpapi-axi search --engine <engine> [--query <query>] [--param key=value]... [flags]
```

Flags: `--engine`, `--query`/`--q`, `--param` (repeatable), `--output <json|md|html|plain|csv>`, `--all-pages`, `--max-pages <1-100>`, `--image <file|->` (requires `engine=google_lens`), `--no-cache`, `--zero-trace`, `--async`, plus all common flags.

Examples:
```bash
serpapi-axi search engine=google coffee shops --jq ".organic_results[].link"
serpapi-axi search --engine youtube --param search_query="lofi beats"
serpapi-axi search engine=google_maps q=pizza ll="@40.7455096,-74.0083012,14z"
serpapi-axi search engine=google q=coffee --all-pages --max-pages 3
serpapi-axi search engine=google_lens --image ./photo.jpg
serpapi-axi search engine=google q=coffee --output md --full
serpapi-axi search engine=google q=coffee --async
```

### `extract`

```bash
serpapi-axi extract <url> [key=value...] [flags]
```

Flags: `--mode <scrape|map|crawl>`, `--output <json|md|html>`, `--include-tags <css>`, `--exclude-tags <css>`, `--no-markdown`, `--page-timeout <1000-120000>`, `--prefetch-delay <0-10000>`, `--max-pages <1-100>`, `--max-depth <0-3>`, `--include-subdomains`, `--no-sitemap`, `--param`, plus all common flags.

### `map`

```bash
serpapi-axi map <url> [key=value...] [flags]
```

Flags: `--no-sitemap`, `--include-subdomains`, `--output <json|md>`, `--param`, plus all common flags. Default output caps at 50 URLs (`--full` shows all).

### `crawl`

```bash
serpapi-axi crawl <url> [key=value...] [flags]
```

Flags: `--max-pages <1-100>`, `--max-depth <0-3>`, `--include-subdomains`, `--include-tags <css>`, `--exclude-tags <css>`, `--no-markdown`, `--page-timeout <1000-120000>`, `--output <json|md>`, `--param`, plus all common flags.

### `archive`

```bash
serpapi-axi archive <search_id> [--output <json|md|html|plain|csv>] [--jq <expr>] [--full] [--json]
```

### `locations`

```bash
serpapi-axi locations <query> [--limit <1-10>] [--jq <expr>] [--json]
```

### `image` (alias `upload-image`)

```bash
serpapi-axi image <file|-> [--jq <expr>] [--json]
```

Uploads JPG/JPEG, PNG, or WebP images up to 500 KB and returns an `image_id` valid for 10 minutes with `engine=google_lens`.

### `login`

For interactive login, run `serpapi login` directly in your terminal. For scripted login:

```bash
printf %s "$SERPAPI_KEY" | serpapi-axi login --stdin --confirm
```

`serpapi-axi` refuses to accept `--api-key` or `api_key=` on the command line so credentials never leak into `ps` or shell history.

## Environment Variables

| Variable | Description |
| --- | --- |
| `SERPAPI_KEY` | API key (takes precedence over `SERPAPI_API_KEY` and `serpapi login`) |
| `SERPAPI_API_KEY` | Fallback API key environment variable |
| `SERPAPI_TIMEOUT` | Default request timeout passed through to `serpapi-cli` |
| `SERPAPI_CLI_BIN` | Override path to the `serpapi` executable if not on `PATH` |

## Cost & Caching Notes

- Identical searches (including `--fields`) repeated within 1 hour are cached and free.
- `no_cache=true` / `--no-cache` forces a fresh, counted search.
- `zero_trace=true` / `--zero-trace` (Enterprise) skips cache and archive storage.
- `archive`, `account`, `locations`, `image` (upload only), `version`, and `completion` do not consume monthly searches.
- Every JSON search/extract/map/crawl summary includes `search_id` and a `help[]` hint showing how to re-read or filter the stored result with `serpapi-axi archive <search_id>` for free.

## Exit Codes & Errors

- `0` — Success
- `2` — `VALIDATION_ERROR` (bad flag, invalid URL, missing required argument, missing `--confirm`, or CLI usage error)
- `1` — Runtime/API error (`AUTH_ERROR`, `RATE_LIMIT`, `NETWORK_ERROR`, `API_ERROR`, `NOT_INSTALLED`, `INTERRUPTED`)

Every error message and warning passes through secret redaction before output.

## Development

```bash
npm install
npm run typecheck
npm test
npm run skill:check
npx -y skills@latest add . --list
```

## License

MIT © Bryce Hamrick
