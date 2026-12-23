import { describe, expect, it } from "vitest";
import { mockSprintGoalResponse, parseBacklogItems } from "./sprintGoalHeuristics";

describe("parseBacklogItems", () => {
  it("strips bullets and numbering from one-item-per-line input", () => {
    expect(parseBacklogItems("- Guest checkout\n* Apple Pay\n1. Order emails\n\n2) Refunds")).toEqual([
      "Guest checkout",
      "Apple Pay",
      "Order emails",
      "Refunds"
    ]);
  });

  it("splits plain sentences without breaking version numbers", () => {
    expect(parseBacklogItems("Upgrade to v2.1 of the API. Add guest checkout.")).toEqual([
      "Upgrade to v2.1 of the API",
      "Add guest checkout"
    ]);
  });
});

describe("mockSprintGoalResponse", () => {
  it("grounds the goal in the backlog items", () => {
    const result = mockSprintGoalResponse("Guest checkout\nApple Pay");
    expect(result.sprintGoal).toContain('"Guest checkout" and "Apple Pay"');
  });

  it("keeps the goal to three items", () => {
    const result = mockSprintGoalResponse("One\nTwo\nThree\nFour\nFive");
    expect(result.sprintGoal).toContain('"One", "Two" and "Three"');
    expect(result.sprintGoal).not.toContain("Four");
  });

  it("falls back to a generic goal when there are no usable items", () => {
    const result = mockSprintGoalResponse("...");
    expect(result.sprintGoal).toContain("highest-priority backlog item");
  });
});
