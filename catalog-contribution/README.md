# Catalog Entry (Draft — Do Not Open PR Until Ready)

Target repository: `https://github.com/kunchenguid/axi`

Proposed `catalog.yaml` entry:

```yaml
- id: serpapi-axi
  name: serpapi-axi
  description: AXI-compliant Node.js CLI wrapper around the official serpapi-cli for searching any SerpApi engine, extracting/mapping/crawling web pages, looking up locations, uploading images for Google Lens, reading archived searches, and checking account quota.
  repo: https://github.com/brycehamrick/serpapi-axi
  install: npm install -g serpapi-axi
  skill: npx -y skills@latest add brycehamrick/serpapi-axi --skill serpapi-axi -g
  tags:
    - search
    - serp
    - scraping
    - cli
```

## Notes Before Contributing

Follow the latest guidelines in https://github.com/kunchenguid/axi/blob/main/CONTRIBUTING.md:

1. Ensure `serpapi-axi` is published on npm and `brycehamrick/serpapi-axi` is public on GitHub.
2. Verify `npx -y skills@latest add brycehamrick/serpapi-axi --skill serpapi-axi -g` resolves cleanly.
3. Confirm no secrets, tokens, or personal project IDs appear anywhere in git history.
4. Fork `kunchenguid/axi`, add the entry to `catalog.yaml`, regenerate docs (`pnpm run docs:gen`), and run repo checks (`pnpm run build`, `pnpm run lint`, `pnpm run format:check`, `pnpm test`).
5. Per `kunchenguid/axi/CONTRIBUTING.md`, check whether PRs targeting `main` currently require the `no-mistakes` git proxy signature before opening the PR.
