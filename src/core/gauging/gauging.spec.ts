import { describe, expect, it } from "vitest";
import { InvalidEntry } from "../ledger/model";
import { gauge, trueProof, volumeFactor } from "./model";

describe("true proof from Table 1", () => {
  describe("given TTB's own worked example, 80.32 proof at 68.36°F", () => {
    it("then it is 76.6 proof", () => {
      expect(trueProof(80.32, 68.36)).toBe(76.6);
    });
  });
  describe("given any reading at 60°F", () => {
    it("then the reading is the true proof", () => {
      expect(Array.from({ length: 200 }, (_, n) => trueProof(n + 1, 60))).toEqual(Array.from({ length: 200 }, (_, n) => n + 1));
    });
  });
  // Cells read straight off the printed pages.
  it.each([
    [76, 11, 97.7],
    [125, 20, 139.6],
    [176, 1, 191.4],
    [189, 10, 199.7],
    [50, 50, 54.1],
    [1, 41, 2.0],
    [30, 41, 33.9],
    [101, 95, 86.1],
    [120, 100, 104.0],
    [130, 100, 114.5],
    [98, 100, 80.8],
  ])("given %d at %d°F, then the printed value is %d", (reading, temp, value) => {
    expect(trueProof(reading, temp)).toBe(value);
  });
  describe("given spirits warmer than 60°F", () => {
    it("then true proof never rises with temperature", () => {
      const rises = [];
      for (let r = 20; r <= 195; r++) for (let t = 60; t < 100; t++) if (trueProof(r, t + 1) > trueProof(r, t)) rises.push([r, t]);
      expect(rises).toEqual([]);
    });
  });
  describe("given a temperature off the table", () => {
    it("then it says what the table covers", () => {
      expect(() => trueProof(120, 110)).toThrow(InvalidEntry);
    });
  });
});

describe("volume at 60°F from Table 7", () => {
  it.each([
    [115, 68, 0.996],
    [200, 60, 1],
    [120, 40, 1.009],
    [100, 100, 0.982],
    [75, 18, 1.014],
  ])("given %d proof at %d°F, then the factor is %d", (proof, temp, factor) => {
    expect(volumeFactor(proof, temp)).toBe(factor);
  });
  describe("given a temperature between two printed ones", () => {
    it("then it takes the value between them", () => {
      expect(volumeFactor(120, 97)).toBe(0.982);
    });
  });
});

describe("a gauge", () => {
  describe("given proof already corrected to 60°F", () => {
    it("then proof gallons are gallons times proof over 100", () => {
      expect(gauge({ gallons: 53, proof: 120, tempF: null }).proofGallons).toBe(63.6);
    });
  });
  describe("given a hydrometer reading at 80°F", () => {
    const g = gauge({ gallons: 53, proof: 120, tempF: 80 });
    it("then the volume is brought to 60°F", () => {
      expect(g.wineGallons).toBe(52.52);
    });
    it("then the readings are kept", () => {
      expect(g.readings).toEqual({ gallons: 53, hydrometer: 120, tempF: 80, volumeFactor: 0.991 });
    });
  });
});
