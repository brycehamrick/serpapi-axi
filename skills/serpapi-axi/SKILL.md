---
name: serpapi-axi
description: "Use serpapi-axi for SerpApi tasks - searching Google, YouTube, Maps, News, Shopping, Lens and other engines, extracting/mapping/crawling web pages, looking up canonical locations, uploading images for Google Lens, reading archived searches, and checking account quota - instead of calling serpapi-cli or the SerpApi HTTP API directly."
---

# serpapi-axi

Agent-ergonomic Node.js CLI wrapper around the official `serpapi-cli`. Returns
compact TOON output, pre-computed counts and metadata (`search_id`,
`credits_consumed`), truncated text with `--full`, structured errors, and
`help[]` next steps pointing to free follow-ups like `archive`.

## Prerequisites & Auth

1. Install the official `serpapi-cli` (e.g. `brew install serpapi/tap/serpapi`).
2. Authenticate via `serpapi login` (saved locally) or set `SERPAPI_KEY` (or
   `SERPAPI_API_KEY`).
3. Install this package globally: `npm install -g serpapi-axi`.

Optional environment variables:
- `SERPAPI_TIMEOUT` — default request timeout (seconds or duration like `2m`)
- `SERPAPI_CLI_BIN` — override path to the `serpapi` binary

Never pass API keys via `--api-key` or `api_key=`.

## When to use

- Check quota and hourly rate limit (free) → `serpapi-axi account`
- Check versions of both wrapper and CLI → `serpapi-axi version`
- Find canonical `location=` values (free, no key) → `serpapi-axi locations Austin --limit 3`
- Run any SerpApi search → `serpapi-axi search engine=google q=coffee --fields "organic_results[].{title, link}"`
- Paginate search results (1 credit/page) → `serpapi-axi search engine=google q=coffee --all-pages --max-pages 3`
- Async search → `serpapi-axi search engine=google q=coffee --async`, then poll with `serpapi-axi archive <id>`
- Re-read or filter a previous search (free) → `serpapi-axi archive <search_id> --jq ".organic_results[].link"`
- Extract a single web page → `serpapi-axi extract https://example.com --output md`
- Map a site's URLs → `serpapi-axi map https://example.com`
- Crawl linked pages (1 credit/page) → `serpapi-axi crawl https://example.com --max-pages 5`
- Upload an image for Google Lens (free, hourly limit) → `serpapi-axi image ./photo.jpg`, or one-step via `serpapi-axi search engine=google_lens --image ./photo.jpg`
- Non-interactive login → `printf %s "$KEY" | serpapi-axi login --stdin --confirm`
- Shell completions → `serpapi-axi completion zsh`
- Unwrapped CLI invocation → `serpapi-axi raw <subcommand> [args...]`

## Invocation

Run `serpapi-axi` with no arguments for live account & CLI status. Run
`serpapi-axi <command> --help` for full flag documentation.

## Conventions

- Default output is compact TOON; pass `--json` for raw JSON.
- Large markdown/text responses truncate with size hints; pass `--full` for
  complete text and unclipped rows.
- Empty list results emit explicit `0 ...` messages, never blank output.
- Cost safety: `account`, `archive`, `locations`, `image`, `version`, and
  `completion` do not consume monthly search credits. `search`, `extract`,
  `map`, and `crawl` consume credits (1 per search/page). Prefer `--jq` on
  `archive <search_id>` instead of re-running searches.
- Exit codes: 0 success, 2 validation/usage/missing `--confirm`, 1 API, auth,
  rate-limit, network, or missing-binary failure. Errors include `code`,
  `error`, and `help[]` recovery hints.
