import { describe, expect, it } from "vitest";
import { firstSentence, mockSprintGoalResponse, parseBacklogItems } from "./sprintGoalHeuristics";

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

describe("firstSentence", () => {
  it("drops everything after the first sentence, including across line breaks", () => {
    expect(firstSentence("Let shoppers pay faster. This boosts sales. It also helps support.")).toBe(
      "Let shoppers pay faster."
    );
    expect(firstSentence("Let shoppers try it!\nThen measure it.")).toBe("Let shoppers try it!");
  });

  it("leaves a single sentence alone, even with periods inside it", () => {
    const goal = "Give U.S. Customers a faster checkout on v2.1 of the app.";
    expect(firstSentence(`  ${goal} `)).toBe(goal);
    expect(firstSentence("")).toBe("");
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
