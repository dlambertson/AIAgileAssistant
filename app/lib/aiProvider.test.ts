import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractJsonObject, getAIContent, QUOTA_ERROR_MESSAGE } from "./aiProvider";

describe("extractJsonObject", () => {
  it("parses a clean JSON object", () => {
    expect(extractJsonObject('{"a":1,"b":"two"}')).toEqual({ a: 1, b: "two" });
  });

  it("extracts JSON wrapped in extra text (e.g. markdown fences)", () => {
    const wrapped = 'Here is the result:\n```json\n{"a":1}\n```\nHope that helps!';
    expect(extractJsonObject(wrapped)).toEqual({ a: 1 });
  });

  it("throws when no JSON object can be found", () => {
    expect(() => extractJsonObject("no json here")).toThrow(/Failed to parse/);
  });
});

describe("getAIContent", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.unstubAllGlobals();
  });

  it("returns null when no provider API key is configured", async () => {
    const content = await getAIContent("system", "user");
    expect(content).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("calls Gemini when GEMINI_API_KEY is set and returns its content", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    (fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: '{"hello":"world"}' }] } }] })
    });

    const content = await getAIContent("system", "user");
    expect(content).toBe('{"hello":"world"}');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect((fetch as any).mock.calls[0][0]).toContain("generativelanguage.googleapis.com");
  });

  it("falls back to OpenAI when only OPENAI_API_KEY is set", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    (fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '{"hello":"world"}' } }] })
    });

    const content = await getAIContent("system", "user");
    expect(content).toBe('{"hello":"world"}');
    expect((fetch as any).mock.calls[0][0]).toContain("api.openai.com");
  });

  it("throws the quota message on a 429 response", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    (fetch as any).mockResolvedValue({ ok: false, status: 429 });

    await expect(getAIContent("system", "user")).rejects.toThrow(QUOTA_ERROR_MESSAGE);
  });

  it("prefers Gemini when both keys are set", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    process.env.OPENAI_API_KEY = "test-key";
    (fetch as any).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "{}" }] } }] })
    });

    await getAIContent("system", "user");
    expect((fetch as any).mock.calls[0][0]).toContain("generativelanguage.googleapis.com");
  });

  it("throws on other provider errors and on empty replies", async () => {
    process.env.GEMINI_API_KEY = "test-key";
    (fetch as any).mockResolvedValue({ ok: false, status: 503, text: async () => "overloaded" });
    await expect(getAIContent("system", "user")).rejects.toThrow("503");

    (fetch as any).mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await expect(getAIContent("system", "user")).rejects.toThrow("missing content");
  });
});