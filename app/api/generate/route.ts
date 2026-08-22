import { NextResponse } from "next/server";
import { getAIContent, extractJsonObject } from "../../lib/aiProvider";
import { inferPriorityEffortFromIdea, mockBacklogResponse, type BacklogResult } from "../../lib/backlogHeuristics";
import { getClientIp, isRateLimited } from "../../lib/rateLimit";

export const runtime = "nodejs";

const SYSTEM_PROMPT = [
  "You are an Agile product coach.",
  "Convert messy product ideas into a single Agile user story and 3-5 acceptance criteria.",
  "Return ONLY valid JSON with this shape:",
  '{ "userStory": "As a..., I want..., so that...", "acceptanceCriteria": ["...", "..."] }',
  "Acceptance criteria must be concise, testable statements."
].join("\n");

type ApiResult = BacklogResult & { source: "ai" | "mock" };

async function generateWithAI(idea: string): Promise<ApiResult> {
  const content = await getAIContent(SYSTEM_PROMPT, `Product idea:\n${idea}\n\nRespond with JSON only.`);
  if (!content) return { ...mockBacklogResponse(idea), source: "mock" };

  const parsed = extractJsonObject(content);
  return {
    userStory: String(parsed?.userStory || "").trim(),
    acceptanceCriteria: Array.isArray(parsed?.acceptanceCriteria)
      ? parsed.acceptanceCriteria.map((x: unknown) => String(x).trim()).filter(Boolean).slice(0, 5)
      : [],
    // Priority/effort are inferred server-side so they remain available with real or mock AI.
    ...inferPriorityEffortFromIdea(idea),
    source: "ai"
  };
}

export async function POST(req: Request) {
  try {
    if (isRateLimited(getClientIp(req))) {
      return NextResponse.json(
        { error: "Too many requests. Please wait a minute and try again." },
        { status: 429 }
      );
    }

    const body = (await req.json().catch(() => null)) as { idea?: unknown } | null;
    const idea = typeof body?.idea === "string" ? body.idea.trim() : "";

    if (!idea) {
      return NextResponse.json(
        { error: "Missing required field: idea" },
        { status: 400 }
      );
    }

    const result = await generateWithAI(idea);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}