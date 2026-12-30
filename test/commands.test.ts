import { describe, expect, it } from "vitest";
import { AxiError } from "axi-sdk-js";
import { homeCommand } from "../src/commands/home.js";
import { accountCommand } from "../src/commands/account.js";
import { archiveCommand } from "../src/commands/archive.js";
import { searchCommand } from "../src/commands/search.js";
import { extractCommand } from "../src/commands/extract.js";
import { mapCommand } from "../src/commands/map.js";
import { crawlCommand } from "../src/commands/crawl.js";
import { locationsCommand } from "../src/commands/locations.js";
import { imageCommand } from "../src/commands/image.js";
import { loginCommand } from "../src/commands/login.js";
import { completionCommand } from "../src/commands/completion.js";
import { versionCommand } from "../src/commands/version.js";
import { rawCommand } from "../src/commands/raw.js";
import { createMockContext, okJson, okText } from "./helpers.js";

describe("homeCommand", () => {
  it("summarizes CLI version and account quota", async () => {
    const { ctx } = createMockContext((input) => {
      if (input.args[0] === "--version") return okText("serpapi version 0.5.1\n");
      return okJson({
        plan_name: "Developer",
        total_searches_left: 4200,
        searches_per_month: 5000,
        account_rate_limit_per_hour: 1000,
      });
    });
    const res = (await homeCommand([], ctx)) as Record<string, unknown>;
    expect(res["serpapi_cli"]).toBe("serpapi version 0.5.1");
    expect(res["plan"]).toBe("Developer");
    expect(res["searches_left"]).toBe("4200 / 5000");
    expect(res["auth"]).toBe("ok");
  });

  it("degrades gracefully when serpapi binary is missing", async () => {
    const { ctx } = createMockContext(() => {
      throw new AxiError("not found", "NOT_INSTALLED");
    });
    const res = (await homeCommand([], ctx)) as Record<string, unknown>;
    expect(res["serpapi_cli"]).toBe("missing");
  });
});

describe("accountCommand", () => {
  it("maps account fields and rejects --fields", async () => {
    const { ctx, calls } = createMockContext(() =>
      okJson({
        account_email: "dev@example.com",
        plan_name: "Free",
        account_status: "Active",
        searches_per_month: 100,
        this_month_usage: 12,
        total_searches_left: 88,
        this_hour_searches: 1,
        account_rate_limit_per_hour: 100,
      }),
    );
    const res = (await accountCommand([], ctx)) as Record<string, unknown>;
    expect(calls[0]?.input.args).toEqual(["account"]);
    expect(res["total_searches_left"]).toBe(88);

    await expect(accountCommand(["--fields", "plan_name"], ctx)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });
});

describe("searchCommand", () => {
  it("passes engine, query, and --fields and summarizes organic results", async () => {
    const { ctx, calls } = createMockContext(() =>
      okJson({
        search_metadata: { id: "abc123", status: "Success", total_time_taken: 1.2 },
        search_parameters: { engine: "google", q: "coffee" },
        search_information: { total_results: 1000000 },
        organic_results: [
          { position: 1, title: "Coffee 1", link: "https://a.example", snippet: "Good coffee" },
          { position: 2, title: "Coffee 2", link: "https://b.example", snippet: "Better coffee" },
        ],
      }),
    );

    const res = (await searchCommand(
      ["engine=google", "q=coffee", "--fields", "organic_results[].{title, link}"],
      ctx,
    )) as Record<string, unknown>;

    expect(calls[0]?.input.args).toEqual([
      "search",
      "engine=google",
      "q=coffee",
      "--fields",
      "organic_results[].{title, link}",
    ]);
    expect(res["search_id"]).toBe("abc123");
    expect(res["organic_results_count"]).toBe(2);
    expect(String((res["help"] as string[]).join(" "))).toContain("archive abc123");
  });

  it("blocks api_key= in params", async () => {
    const { ctx } = createMockContext(() => okJson({}));
    await expect(
      searchCommand(["engine=google", "api_key=leak"], ctx),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("validates --max-pages requires --all-pages", async () => {
    const { ctx } = createMockContext(() => okJson({}));
    await expect(
      searchCommand(["engine=google", "q=coffee", "--max-pages", "3"], ctx),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("validates --image requires engine=google_lens", async () => {
    const { ctx } = createMockContext(() => okJson({}));
    await expect(
      searchCommand(["engine=google", "--image", "./pic.jpg"], ctx),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("archiveCommand", () => {
  it("fetches archived search in markdown and truncates without --full", async () => {
    const longMd = "# Title\n" + "a".repeat(5000);
    const { ctx, calls } = createMockContext(() => okText(longMd));
    const res = (await archiveCommand(["abc123", "--output", "md"], ctx)) as Record<string, unknown>;
    expect(calls[0]?.input.args).toEqual(["archive", "abc123", "output=md"]);
    expect(res["chars"]).toBe(longMd.length);
    expect(String(res["content"])).toContain("truncated");
  });
});

describe("extract / map / crawl commands", () => {
  it("extracts a page and rejects non-http URLs", async () => {
    const { ctx, calls } = createMockContext(() =>
      okJson({
        search_metadata: { id: "ext1", credits_consumed: 1 },
        url: "https://example.com",
        title: "Example Domain",
        markdown: "# Example",
      }),
    );
    const res = (await extractCommand(["https://example.com", "--include-tags", "p"], ctx)) as Record<string, unknown>;
    expect(calls[0]?.input.args).toEqual([
      "extract",
      "https://example.com",
      "include_tags=p",
    ]);
    expect(res["title"]).toBe("Example Domain");

    await expect(extractCommand(["file:///etc/passwd"], ctx)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("maps URLs and returns definitive empty state when none found", async () => {
    const { ctx } = createMockContext(() => okJson({ urls: [] }));
    const res = (await mapCommand(["https://example.com"], ctx)) as Record<string, unknown>;
    expect(res["result"]).toBe("0 URLs discovered for https://example.com");
  });

  it("crawls pages and summarizes counts and errors", async () => {
    const { ctx, calls } = createMockContext(() =>
      okJson({
        search_metadata: { id: "cr1", credits_consumed: 2 },
        pages: [
          { url: "https://example.com", depth: 0, title: "Home", markdown: "hello" },
          { url: "https://example.com/bad", depth: 1, error: "robots.txt disallowed" },
        ],
      }),
    );
    const res = (await crawlCommand(
      ["https://example.com", "--max-pages", "2", "--max-depth", "1"],
      ctx,
    )) as Record<string, unknown>;
    expect(calls[0]?.input.args).toEqual([
      "crawl",
      "https://example.com",
      "max_pages=2",
      "max_depth=1",
    ]);
    expect(res["pages_count"]).toBe(2);
    expect(res["failed_count"]).toBe(1);
  });
});

describe("locations / image / login / completion / version / raw", () => {
  it("looks up locations with empty state handling", async () => {
    const { ctx } = createMockContext(() => okJson([]));
    const res = (await locationsCommand(["Nowhereville"], ctx)) as Record<string, unknown>;
    expect(res["result"]).toBe('0 locations found for "Nowhereville"');
  });

  it("uploads an image and returns Google Lens guidance", async () => {
    const { ctx, calls } = createMockContext(() => okJson({ image_id: "img_123" }));
    const res = (await imageCommand(["./photo.jpg"], ctx)) as Record<string, unknown>;
    expect(calls[0]?.input.args).toEqual(["image", "./photo.jpg"]);
    expect(res["image_id"]).toBe("img_123");
  });

  it("gates login behind --stdin and --confirm", async () => {
    const { ctx } = createMockContext(() => okText("ok"));
    await expect(loginCommand([], ctx)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(loginCommand(["--stdin"], ctx)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("validates completion shells", async () => {
    const { ctx } = createMockContext(() => okText("# zsh completion"));
    expect(await completionCommand(["zsh"], ctx)).toBe("# zsh completion");
    await expect(completionCommand(["tcsh"], ctx)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("reports wrapper and CLI versions", async () => {
    const { ctx } = createMockContext(() => okText("serpapi version 0.5.1\n"));
    const res = (await versionCommand([], ctx)) as Record<string, unknown>;
    expect(res["serpapi_cli"]).toBe("serpapi version 0.5.1");
  });

  it("blocks --api-key in raw pass-through", async () => {
    const { ctx } = createMockContext(() => okText("ok"));
    await expect(rawCommand(["account", "--api-key", "secret"], ctx)).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });
});
