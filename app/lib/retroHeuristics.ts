// Pure, deterministic retro-mock logic. Split out from the route handler so it can be
// unit tested directly (Next.js route.ts files only allow HTTP-method exports).

export type RetroResult = {
  whatWentWell: string[];
  whatDidntGoWell: string[];
  actionItems: string[];
};

export function includesAny(haystack: string, needles: readonly string[]) {
  return needles.some((n) => haystack.includes(n));
}

const POSITIVE_WORDS = [
  "shipped", "completed", "delivered", "resolved", "improved", "ahead",
  "smooth", "success", "on time", "great", "finished"
];
const NEGATIVE_WORDS = [
  "blocked", "delay", "delayed", "bug", "issue", "missed", "struggled",
  "difficult", "late", "broken", "unclear", "scope creep", "dependency", "stuck"
];

export function mockRetroResponse(summary: string): RetroResult {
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