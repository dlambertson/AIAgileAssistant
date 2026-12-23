import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QUOTA_ERROR_MESSAGE } from "../lib/aiProvider";
import { POST as generate } from "./generate/route";
import { POST as retro } from "./retro/route";
import { POST as sprintGoal } from "./sprint-goal/route";

// These tests call the real route handlers, but with a fake `fetch`, so no AI quota is used.

// Each request gets its own IP by default, so the rate limiter doesn't link tests together.
let nextIp = 0;
function post(body: string, ip = `test-ip-${nextIp++}`) {
  return new Request("http://localhost/api", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body
  });
}

function geminiReplies(text: string) {
  vi.mocked(fetch).mockResolvedValue(
    new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }))
  );
}

beforeEach(() => {
  // Empty keys mean "no provider configured", whatever is set on the machine running this.
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

// Rules every route must follow. Add new routes here to get these checks for free.
describe.each([
  { name: "generate", handler: generate, field: "idea" },
  { name: "sprint-goal", handler: sprintGoal, field: "backlogItems" },
  { name: "retro", handler: retro, field: "summary" }
])("POST /api/$name", ({ handler, field }) => {
  const validBody = JSON.stringify({ [field]: "Guest checkout" });

  it.each([
    ["missing", "{}"],
    ["blank", JSON.stringify({ [field]: "   " })],
    ["not a string", JSON.stringify({ [field]: 42 })],
    ["in a body that isn't valid JSON", "not json"]
  ])("returns 400 when the input is %s", async (_case, body) => {
    const res = await handler(post(body));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain(field);
  });

  it("returns a response marked as mock when no API key is set", async () => {
    const res = await handler(post(validBody));
    expect(res.status).toBe(200);
    expect((await res.json()).source).toBe("mock");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows the quota error instead of falling back to the mock", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.mocked(fetch).mockResolvedValue(new Response("", { status: 429 }));

    const res = await handler(post(validBody));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: QUOTA_ERROR_MESSAGE });
  });

  it("returns an error when the AI reply isn't JSON", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    geminiReplies("Sorry, I can't help with that.");

    const res = await handler(post(validBody));
    expect(res.status).toBe(500);
    expect((await res.json()).error).toContain("Failed to parse");
  });

  it("returns 429 without calling the AI once an IP passes the rate limit", async () => {
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.mocked(fetch).mockImplementation(async () => new Response("", { status: 429 }));
    const ip = `busy-ip-${field}`;

    for (let i = 0; i < 10; i++) await handler(post(validBody, ip));
    const res = await handler(post(validBody, ip));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toContain("Too many requests");
    expect(fetch).toHaveBeenCalledTimes(10);
  });
});

describe("AI replies", () => {
  beforeEach(() => vi.stubEnv("GEMINI_API_KEY", "test-key"));

  it("generate: sends the idea to the AI and takes priority/effort from the rules", async () => {
    geminiReplies(
      JSON.stringify({ userStory: " As a shopper... ", acceptanceCriteria: ["One", " ", "Two"], priority: "L" })
    );
    const res = await generate(post(JSON.stringify({ idea: "Urgent: checkout is broken" })));

    expect(await res.json()).toEqual({
      userStory: "As a shopper...",
      acceptanceCriteria: ["One", "Two"],
      priority: "H", // from the rules, not the AI's "L"
      effort: "S",
      source: "ai"
    });
    expect(String(vi.mocked(fetch).mock.calls[0][1]?.body)).toContain("Urgent: checkout is broken");
  });

  it("sprint-goal: keeps only the first sentence", async () => {
    geminiReplies(JSON.stringify({ sprintGoal: "Let shoppers pay faster. We will also add emails." }));
    const res = await sprintGoal(post(JSON.stringify({ backlogItems: "Apple Pay" })));

    expect(await res.json()).toEqual({ sprintGoal: "Let shoppers pay faster.", source: "ai" });
  });

  it("retro: caps long lists at five and handles missing ones", async () => {
    geminiReplies(JSON.stringify({ whatWentWell: ["1", "2", "3", "4", "5", "6"], actionItems: "oops" }));
    const res = await retro(post(JSON.stringify({ summary: "We shipped." })));

    expect(await res.json()).toEqual({
      whatWentWell: ["1", "2", "3", "4", "5"],
      whatDidntGoWell: [],
      actionItems: [],
      source: "ai"
    });
  });
});
