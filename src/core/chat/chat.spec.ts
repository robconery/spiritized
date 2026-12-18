import { describe, expect, it } from "vitest";
import { historyFor, proposalLine, resultText, runsAlone, starterQuestions, MAX_RESULT } from "./model";

describe("given a tool the assistant wants to call", () => {
  describe("when the tool only reads", () => {
    it("then it runs without asking", () => {
      expect(runsAlone({ readOnly: true })).toBe(true);
    });
  });
  describe("when the tool changes something", () => {
    it("then it becomes a card to tap instead", () => {
      expect(runsAlone({})).toBe(false);
    });
  });
  describe("when the tool is unknown", () => {
    it("then it does not run", () => {
      expect(runsAlone(undefined)).toBe(false);
    });
  });
});

describe("given an earlier conversation", () => {
  describe("when it starts with an answer and holds a blank line", () => {
    const kept = historyFor([
      { role: "assistant", text: "Morning." },
      { role: "user", text: "What's in FV-2?" },
      { role: "assistant", text: "   " },
      { role: "user", text: "And FV-3?" },
    ]);
    it("then the model sees it from the first question", () => {
      expect(kept[0]).toEqual({ role: "user", text: "What's in FV-2?" });
    });
    it("then blank lines are dropped", () => {
      expect(kept).toHaveLength(2);
    });
  });
  describe("when it is long", () => {
    const lines = Array.from({ length: 40 }, (_, n) => ({ role: n % 2 ? ("assistant" as const) : ("user" as const), text: `line ${n}` }));
    it("then only the last sixteen lines are kept", () => {
      expect(historyFor(lines)).toHaveLength(16);
    });
  });
});

describe("given a large tool result", () => {
  const text = resultText({ rows: "x".repeat(MAX_RESULT * 2) });
  it("then it is cut and says so", () => {
    expect(text.endsWith("(cut: ask for a narrower list)")).toBe(true);
  });
});

describe("given a proposed reading", () => {
  const line = proposalLine("Log a fermenter reading", { vessel: "FV-2", gravity: 1.01, tempF: 82, note: undefined });
  it("then the card reads in the distillery's words", () => {
    expect(line).toBe("Log a fermenter reading · FV-2 · gravity 1.01 · temp 82 °F");
  });
});

describe("given a distillery with two fermenters going and drafts waiting", () => {
  const qs = starterQuestions({ fermenting: [{ vessel: "FV-1", day: 2 }, { vessel: "FV-4", day: 6 }], barrelsAging: 30, oldestBarrel: "B-001", draftsWaiting: 3, firstVessel: "FV-1", canClose: true });
  it("then the first question is about the batch furthest along", () => {
    expect(qs[0]).toBe("How's FV-4 doing?");
  });
  it("then it offers four questions", () => {
    expect(qs).toHaveLength(4);
  });
});
