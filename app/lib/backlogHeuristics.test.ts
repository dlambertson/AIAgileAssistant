import { describe, expect, it } from "vitest";
import { inferPriorityEffortFromIdea, mockBacklogResponse } from "./backlogHeuristics";

describe("inferPriorityEffortFromIdea", () => {
  it("scores urgent, security-sensitive bugs as high priority", () => {
    const { priority } = inferPriorityEffortFromIdea("Urgent: login is broken and users can't sign in");
    expect(priority).toBe("H");
  });

  it("scores explicitly optional requests as low priority", () => {
    const { priority } = inferPriorityEffortFromIdea("Nice to have: polish the button copy, purely optional");
    expect(priority).toBe("L");
  });

  it("scores a mildly relevant idea as medium priority", () => {
    const { priority } = inferPriorityEffortFromIdea("Add a CSV export for reports");
    expect(priority).toBe("M");
  });

  it("scores a plain, unqualified idea as low priority", () => {
    const { priority } = inferPriorityEffortFromIdea("Show a list of projects");
    expect(priority).toBe("L");
  });

  it("scores multi-step integrations with audit/permissions needs as large effort", () => {
    const { effort } = inferPriorityEffortFromIdea(
      "Create a workflow that migrates data through a multi-step approval integration with full audit history and permissions"
    );
    expect(effort).toBe("L");
  });

  it("scores small copy/UI tweaks as small effort", () => {
    const { effort } = inferPriorityEffortFromIdea("Quick, minor label text change in the UI");
    expect(effort).toBe("S");
  });

  it("is case-insensitive", () => {
    const lower = inferPriorityEffortFromIdea("urgent critical blocker");
    const upper = inferPriorityEffortFromIdea("URGENT CRITICAL BLOCKER");
    expect(upper).toEqual(lower);
  });
});

describe("mockBacklogResponse", () => {
  it("produces a user story in the As a / I want / so that shape", () => {
    const result = mockBacklogResponse("I want to search and filter customer orders by status");
    expect(result.userStory).toMatch(/^As a .+, I want to .+, so that I can .+\.$/);
  });

  it("always includes at least the four fundamental acceptance criteria", () => {
    const result = mockBacklogResponse("Let admins manage user permissions");
    expect(result.acceptanceCriteria.length).toBeGreaterThanOrEqual(4);
  });

  it("grounds the story in a recognized entity from the idea text", () => {
    const result = mockBacklogResponse("I need to track invoices and billing status");
    expect(result.userStory.toLowerCase()).toContain("invoice");
  });

  it("keeps priority/effort consistent with inferPriorityEffortFromIdea for the same idea", () => {
    const idea = "Urgent: fix the broken checkout payment flow";
    const result = mockBacklogResponse(idea);
    const expected = inferPriorityEffortFromIdea(idea);
    expect(result.priority).toBe(expected.priority);
    expect(result.effort).toBe(expected.effort);
  });
});