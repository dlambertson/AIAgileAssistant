// Pure, deterministic sprint-goal mock logic. Split out from the route handler so it can be
// unit tested directly (Next.js route.ts files only allow HTTP-method exports).

export type SprintGoalResult = {
  sprintGoal: string;
};

// Turns pasted text into a clean list of backlog items. Handles one item per line
// (with or without bullets/numbers) as well as plain sentences.
export function parseBacklogItems(text: string): string[] {
  return text
    .split("\n")
    // Strip list markers before splitting sentences, so the "." in "1. Item" isn't a sentence end.
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ""))
    .flatMap((line) => line.split(/[.;!?]\s+/))
    .map((item) => item.replace(/[.;!?\s]+$/, "").trim())
    .filter(Boolean);
}

// Keeps only the first sentence. A sentence ends at . ! or ? followed by a space and a capital
// letter, unless a single letter comes before it (so "U.S. Customers" isn't cut in half).
export function firstSentence(text: string): string {
  const oneLine = text.replace(/\s+/g, " ").trim();
  const end = oneLine.search(/(?<!\b[A-Za-z])[.!?] (?=[A-Z])/);
  return end === -1 ? oneLine : oneLine.slice(0, end + 1);
}

// ["a", "b", "c"] -> "a, b and c"
function joinNaturally(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export function mockSprintGoalResponse(backlogItems: string): SprintGoalResult {
  // A sprint goal should be focused, so only the first few items shape it. The mock can't
  // find a real theme across items like the AI can; it just stays grounded in the input.
  const focus = parseBacklogItems(backlogItems)
    .slice(0, 3)
    .map((item) => `"${item}"`);

  return {
    sprintGoal: focus.length
      ? `Deliver a working, reviewable increment focused on ${joinNaturally(focus)}.`
      : "Deliver a working, reviewable increment of the highest-priority backlog item."
  };
}
