/**
 * Gauging by hydrometer and thermometer, with the TTB Gauging Manual tables as data (27 CFR part 30).
 * Table 1 turns a hydrometer reading at a temperature into true proof at 60 degrees F.
 * Table 7 turns a volume measured at that temperature into wine gallons at 60 degrees F.
 */
import { InvalidEntry, checkGauge, proofGallons, round2 } from "../../ledger/model";
import { TABLE_1 } from "./table-1";
import { TABLE_7 } from "./table-7";

/** The columns of Table 1, decoded once: true proof in tenths by degree and hydrometer reading. */
const column = (() => {
  const cache = new Map<number, { first: number; tenths: number[] }>();
  return (tempF: number) => {
    const known = cache.get(tempF);
    if (known) return known;
    const row = TABLE_1[tempF - 1];
    if (!row) return null;
    const [first, start, steps] = row;
    const tenths = [start];
    for (const c of steps) tenths.push(tenths[tenths.length - 1] + parseInt(c, 36));
    const col = { first, tenths };
    cache.set(tempF, col);
    return col;
  };
})();

const printed = (reading: number, tempF: number): number | null => {
  const col = column(tempF);
  return col?.tenths[reading - col.first] ?? null;
};

/**
 * True proof from Table 1. Between whole degrees it interpolates the way TTB shows: the step to the
 * next reading and the step to the next degree, each times its fraction, rounded to a tenth.
 */
export function trueProof(reading: number, tempF: number): number {
  if (!Number.isFinite(tempF) || tempF < 1 || tempF > 100) throw new InvalidEntry("The TTB table covers 1 to 100°F. Let the sample warm or cool, then gauge it again.");
  const r = Math.floor(reading);
  const t = Math.floor(tempF);
  const at = printed(r, t);
  const offTable = () => new InvalidEntry(`The TTB table has no entry for a reading of ${reading} at ${tempF}°F. Check both numbers.`);
  if (at === null) throw offTable();
  let tenths = at;
  if (reading > r) {
    const next = printed(r + 1, t);
    if (next === null) throw offTable();
    tenths += (reading - r) * (next - at);
  }
  if (tempF > t) {
    const next = printed(r, t + 1);
    if (next === null) throw offTable();
    tenths += (tempF - t) * (next - at);
  }
  return Math.round(tenths + 1e-9) / 10;
}

/** The Table 7 factor for spirits of this true proof measured at this temperature, to three decimals. */
export function volumeFactor(proof: number, tempF: number): number {
  const none = () => new InvalidEntry(`The TTB volume table has no entry for ${proof} proof at ${tempF}°F. It covers 18 to 100°F.`);
  if (!Number.isFinite(tempF) || tempF < 18 || tempF > 100 || proof < 0 || proof > 200) throw none();
  const t = Math.min(Math.floor((tempF - 18) / 2), TABLE_7.length - 2);
  const p = Math.min(Math.floor(proof / 5), 39);
  const tf = (tempF - 18) / 2 - t;
  const pf = proof / 5 - p;
  let sum = 0;
  for (const [i, j, weight] of [
    [t, p, (1 - tf) * (1 - pf)],
    [t, p + 1, (1 - tf) * pf],
    [t + 1, p, tf * (1 - pf)],
    [t + 1, p + 1, tf * pf],
  ] as const) {
    if (weight < 1e-9) continue;
    const cell = TABLE_7[i][j];
    if (cell === null) throw none();
    sum += cell * weight;
  }
  return Math.round(sum) / 1000;
}

/** What someone read off the instruments. No temperature means the proof is already true and the volume is at 60 degrees F. */
export type Instruments = { gallons: number; proof: number; tempF: number | null };

/** A finished gauge: what goes in the ledger, with the readings it came from. */
export type Gauge = {
  wineGallons: number;
  proof: number;
  proofGallons: number;
  readings: { gallons: number; hydrometer: number; tempF: number; volumeFactor: number } | null;
};

/** Wine gallons at 60 degrees F, true proof and proof gallons from what was read. */
export function gauge(i: Instruments): Gauge {
  checkGauge(i.gallons, i.proof);
  if (i.tempF === null) return { wineGallons: round2(i.gallons), proof: i.proof, proofGallons: proofGallons(i.gallons, i.proof), readings: null };
  const proof = trueProof(i.proof, i.tempF);
  const factor = volumeFactor(proof, i.tempF);
  const wineGallons = round2(i.gallons * factor);
  checkGauge(wineGallons, proof);
  return { wineGallons, proof, proofGallons: proofGallons(wineGallons, proof), readings: { gallons: i.gallons, hydrometer: i.proof, tempF: i.tempF, volumeFactor: factor } };
}
