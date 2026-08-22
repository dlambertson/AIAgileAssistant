import { describe, expect, it } from "vitest";
import { getClientIp, isRateLimited } from "./rateLimit";

describe("isRateLimited", () => {
  it("allows requests up to the limit", () => {
    const ip = "10.0.0.1";
    const now = 1_000_000;
    for (let i = 0; i < 10; i++) {
      expect(isRateLimited(ip, now)).toBe(false);
    }
  });

  it("blocks requests once the limit is exceeded within the window", () => {
    const ip = "10.0.0.2";
    const now = 2_000_000;
    for (let i = 0; i < 10; i++) isRateLimited(ip, now);
    expect(isRateLimited(ip, now)).toBe(true);
  });

  it("resets the count once the window has passed", () => {
    const ip = "10.0.0.3";
    const start = 3_000_000;
    for (let i = 0; i < 10; i++) isRateLimited(ip, start);
    expect(isRateLimited(ip, start)).toBe(true);

    expect(isRateLimited(ip, start + 60_001)).toBe(false);
  });

  it("tracks separate IPs independently", () => {
    const now = 4_000_000;
    for (let i = 0; i < 10; i++) isRateLimited("10.0.0.4", now);
    expect(isRateLimited("10.0.0.4", now)).toBe(true);
    expect(isRateLimited("10.0.0.5", now)).toBe(false);
  });
});

describe("getClientIp", () => {
  it("reads the first IP from a comma-separated x-forwarded-for header", () => {
    const req = new Request("http://localhost/api/generate", {
      headers: { "x-forwarded-for": "203.0.113.5, 70.41.3.18" }
    });
    expect(getClientIp(req)).toBe("203.0.113.5");
  });

  it("falls back to 'unknown' when the header is missing", () => {
    const req = new Request("http://localhost/api/generate");
    expect(getClientIp(req)).toBe("unknown");
  });
});