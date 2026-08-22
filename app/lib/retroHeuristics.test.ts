import { describe, expect, it } from "vitest";
import { mockRetroResponse } from "./retroHeuristics";

describe("mockRetroResponse", () => {
  it("buckets a positive sentence into whatWentWell", () => {
    const result = mockRetroResponse("We shipped the checkout flow ahead of schedule.");
    expect(result.whatWentWell.length).toBeGreaterThan(0);
    expect(result.whatWentWell[0].toLowerCase()).toContain("shipped");
  });

  it("buckets a negative sentence into whatDidntGoWell", () => {
    const result = mockRetroResponse("The reporting integration got blocked by unclear requirements.");
    expect(result.whatDidntGoWell.length).toBeGreaterThan(0);
    expect(result.whatDidntGoWell[0].toLowerCase()).toContain("blocked");
  });

  it("splits mixed input into the correct buckets", () => {
    const result = mockRetroResponse(
      "We shipped the checkout flow ahead of schedule. The reporting API integration got blocked twice and slipped a week."
    );
    expect(result.whatWentWell.some((s) => s.toLowerCase().includes("shipped"))).toBe(true);
    expect(result.whatDidntGoWell.some((s) => s.toLowerCase().includes("blocked"))).toBe(true);
  });

  it("derives one action item per didn't-go-well item, up to three", () => {
    const result = mockRetroResponse(
      "Testing was delayed. Deploys were late. The API was broken. Requirements stayed unclear."
    );
    expect(result.actionItems.length).toBe(3);
    expect(result.actionItems.length).toBeLessThanOrEqual(result.whatDidntGoWell.length);
  });

  it("falls back to a generic item when no sentence matches either sentiment", () => {
    const result = mockRetroResponse("The team met on Tuesday and reviewed the roadmap.");
    expect(result.whatWentWell).toEqual(["The team completed planned work without major disruption."]);
    expect(result.whatDidntGoWell).toEqual(["Some tasks took longer than expected to estimate accurately."]);
  });
});