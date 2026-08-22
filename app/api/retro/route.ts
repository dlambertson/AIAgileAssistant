import { NextResponse } from "next/server";
import { getAIContent, extractJsonObject } from "../../lib/aiProvider";
import { mockRetroResponse, type RetroResult } from "../../lib/retroHeuristics";
import { getClientIp, isRateLimited } from "../../lib/rateLimit";

export const runtime = "nodejs";

const SYSTEM_PROMPT = [
  "You are an Agile coach facilitating a sprint retrospective.",
  "Given a summary of what happened during a sprint, produce retro discussion points.",
  "Return ONLY valid JSON with this shape:",
  '{ "whatWentWell": ["...", "..."], "whatDidntGoWell": ["...", "..."], "actionItems": ["...", "..."] }',
  "Each list should have 2-4 concise, specific items grounded in the sprint summary.",
  "Action items should be concrete next steps the team can commit to, not vague advice."
].join("\n");

function toStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map((x) => String(x).trim()).filter(Boolean).slice(0, 5) : [];
}

type ApiResult = RetroResult & { source: "ai" | "mock" };

async function generateRetro(summary: string): Promise<ApiResult> {
  const content = await getAIContent(SYSTEM_PROMPT, `Sprint summary:\n${summary}\n\nRespond with JSON only.`);
  if (!content) return { ...mockRetroResponse(summary), source: "mock" };

  const parsed = extractJsonObject(content);
  return {
    whatWentWell: toStringList(parsed?.whatWentWell),
    whatDidntGoWell: toStringList(parsed?.whatDidntGoWell),
    actionItems: toStringList(parsed?.actionItems),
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

    const body = (await req.json().catch(() => null)) as { summary?: unknown } | null;
    const summary = typeof body?.summary === "string" ? body.summary.trim() : "";

    if (!summary) {
      return NextResponse.json({ error: "Missing required field: summary" }, { status: 400 });
    }

    const result = await generateRetro(summary);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}