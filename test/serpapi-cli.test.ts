import { describe, expect, it } from "vitest";
import { parseStderr, redact } from "../src/lib/serpapi-cli.js";

describe("redact", () => {
  it("redacts api_key query parameters", () => {
    const out = redact("GET https://serpapi.com/search.json?q=coffee&api_key=supersecret123&hl=en");
    expect(out).toBe("GET https://serpapi.com/search.json?q=coffee&api_key=[REDACTED]&hl=en");
  });

  it("redacts known env secret values", () => {
    const secret = "abc123456789xyz";
    expect(redact(`bad key: ${secret}`, [secret])).toBe("bad key: [REDACTED]");
  });

  it("redacts api_key JSON fields", () => {
    const out = redact('{"api_key":"topsecretkeyvalue"}');
    expect(out).toBe('{"api_key":"[REDACTED]"}');
  });
});

describe("parseStderr", () => {
  it("parses error, warning, and debug JSON lines", () => {
    const raw = [
      JSON.stringify({ debug: { phase: "dns", ms: 4 } }),
      JSON.stringify({ warning: { message: "response is 42 KB" } }),
      JSON.stringify({ error: { code: "api_error", message: "Invalid API key", status: 401 } }),
    ].join("\n");

    const parsed = parseStderr(raw);
    expect(parsed.debugLines).toHaveLength(1);
    expect(parsed.warnings).toEqual(["response is 42 KB"]);
    expect(parsed.error).toEqual({
      code: "api_error",
      message: "Invalid API key",
      status: 401,
    });
  });

  it("redacts secrets inside stderr warnings and errors", () => {
    const secret = "mysecretkey999";
    const raw = JSON.stringify({
      error: { code: "api_error", message: `rejected ${secret}`, status: 401 },
    });
    const parsed = parseStderr(raw, [secret]);
    expect(parsed.error?.message).toBe("rejected [REDACTED]");
  });
});
