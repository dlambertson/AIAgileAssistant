import { NextResponse } from "next/server";
import { getAIContent, extractJsonObject } from "../../lib/aiProvider";

export const runtime = "nodejs";

type RetroResponse = {
  whatWentWell: string[];
  whatDidntGoWell: string[];
  actionItems: string[];
};

function includesAny(haystack: string, needles: readonly string[]) {
  return needles.some((n) => haystack.includes(n));
}

const SYSTEM_PROMPT = [
  "You are an Agile coach facilitating a sprint retrospective.",
  "Given a summary of what happened during a sprint, produce retro discussion points.",
  "Return ONLY valid JSON with this shape:",
  '{ "whatWentWell": ["...", "..."], "whatDidntGoWell": ["...", "..."], "actionItems": ["...", "..."] }',
  "Each list should have 2-4 concise, specific items grounded in the sprint summary.",
  "Action items should be concrete next steps the team can commit to, not vague advice."
].join("\n");

const POSITIVE_WORDS = [
  "shipped", "completed", "delivered", "resolved", "improved", "ahead",
  "smooth", "success", "on time", "great", "finished"
];
const NEGATIVE_WORDS = [
  "blocked", "delay", "delayed", "bug", "issue", "missed", "struggled",
  "difficult", "late", "broken", "unclear", "scope creep", "dependency", "stuck"
];

function mockResponse(summary: string): RetroResponse {
  // Deterministic heuristic: bucket sentences by sentiment keywords so the mock
  // still feels grounded in what was typed, without needing a real AI call.
  const sentences = summary
    .split(/[\n.!?]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const wentWell = sentences.filter((s) => includesAny(s.toLowerCase(), POSITIVE_WORDS));
  const didntGoWell = sentences.filter((s) => includesAny(s.toLowerCase(), NEGATIVE_WORDS));

  const whatWentWell = (wentWell.length ? wentWell : ["The team completed planned work without major disruption."]).slice(0, 4);
  const whatDidntGoWell = (didntGoWell.length ? didntGoWell : ["Some tasks took longer than expected to estimate accurately."]).slice(0, 4);

  const actionItems = whatDidntGoWell
    .map((item) => `Discuss the root cause of "${item}" and agree on an owner and follow-up date.`)
    .slice(0, 3);

  return { whatWentWell, whatDidntGoWell, actionItems };
}

function toStringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map((x) => String(x).trim()).filter(Boolean).slice(0, 5) : [];
}

async function generateRetro(summary: string): Promise<RetroResponse> {
  const content = await getAIContent(SYSTEM_PROMPT, `Sprint summary:\n${summary}\n\nRespond with JSON only.`);
  if (!content) return mockResponse(summary);

  const parsed = extractJsonObject(content);
  return {
    whatWentWell: toStringList(parsed?.whatWentWell),
    whatDidntGoWell: toStringList(parsed?.whatDidntGoWell),
    actionItems: toStringList(parsed?.actionItems)
  };
}

export async function POST(req: Request) {
  try {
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