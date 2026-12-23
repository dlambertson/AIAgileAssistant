import { NextResponse } from "next/server";
import { getAIContent, extractJsonObject } from "../../lib/aiProvider";
import { firstSentence, mockSprintGoalResponse, type SprintGoalResult } from "../../lib/sprintGoalHeuristics";
import { getClientIp, isRateLimited } from "../../lib/rateLimit";

export const runtime = "nodejs";

const SYSTEM_PROMPT = [
  "You are an Agile coach helping a team with sprint planning.",
  "Given the backlog items planned for a sprint, write one sprint goal.",
  "Return ONLY valid JSON with this shape:",
  '{ "sprintGoal": "..." }',
  "The sprint goal must be exactly one concise, high-level sentence of at most 25 words.",
  "Describe the outcome and who benefits. Do not list the individual items or implementation details.",
  "If the items don't share a theme, focus the goal on the most valuable one.",
  "Stay grounded in the items. Do not invent numeric targets."
].join("\n");

type ApiResult = SprintGoalResult & { source: "ai" | "mock" };

async function generateSprintGoal(backlogItems: string): Promise<ApiResult> {
  const content = await getAIContent(
    SYSTEM_PROMPT,
    `Planned backlog items:\n${backlogItems}\n\nRespond with JSON only.`
  );
  if (!content) return { ...mockSprintGoalResponse(backlogItems), source: "mock" };

  const parsed = extractJsonObject(content);
  return {
    // The prompt asks for one sentence; this guarantees it if the AI adds more.
    sprintGoal: firstSentence(String(parsed?.sprintGoal || "")),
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

    const body = (await req.json().catch(() => null)) as { backlogItems?: unknown } | null;
    const backlogItems = typeof body?.backlogItems === "string" ? body.backlogItems.trim() : "";

    if (!backlogItems) {
      return NextResponse.json({ error: "Missing required field: backlogItems" }, { status: 400 });
    }

    const result = await generateSprintGoal(backlogItems);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
