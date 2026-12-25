/**
 * Square items matched to Proofline products. Square sells an "item variation": a bottle, a
 * pour or a T-shirt. Each one is matched to a bottle, to a pour of a product, or ignored.
 */
import { InvalidEntry } from "../../ledger/model";
import type { Sku } from "../../plant/model";

export type Target = { kind: "bottle"; skuId: string } | { kind: "pour"; skuId: string; ml: number } | { kind: "ignore" };
export type SquareItem = { variationId: string; name: string; variation: string; sku: string | null; priceCents: number | null; target: Target | null };
export type SquareLocation = { id: string; name: string; timezone: string; active: boolean; facilityId: string | null };

/** `shelf`: sales come off tasting-room stock. `bond`: bottles sell straight from bond and the Reconciler drafts the removal. */
export type SaleMode = "shelf" | "bond";

export type Proposal = { target: Target | null; why: string; sure: boolean };

const OZ_ML = 29.5735;
/** Square searches at most ten locations at once. */
export const MAX_LOCATIONS = 10;
/** 1.5 oz, a standard pour. */
export const STANDARD_POUR_ML = 44;
const POUR_WORDS = /\b(pours?|neat|rocks|cocktails?|flights?|tast(?:e|er|ing)|shots?|drams?|dbl|double|single|glass|highball|sour|old fashioned|negroni|martini|mule|manhattan|daiquiri|mai tai|spritz|tonic)\b/;

const words = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[’'`]/g, "")
    .replace(/[^a-z0-9.]+/g, " ")
    .trim();
const code = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The volume written in a name: "750ml", "1.75 L", "1.5 oz". */
export function sizeIn(text: string): number | null {
  const t = text.toLowerCase();
  const ml = /(\d+(?:\.\d+)?)\s*ml\b/.exec(t);
  if (ml) return Math.round(Number(ml[1]));
  const cl = /(\d+(?:\.\d+)?)\s*cl\b/.exec(t);
  if (cl) return Math.round(Number(cl[1]) * 10);
  const oz = /(\d*\.?\d+)\s*(?:fl\.?\s*)?oz\b/.exec(t);
  if (oz) return Math.round(Number(oz[1]) * OZ_ML);
  const l = /(\d+(?:\.\d+)?)\s*(?:l|lt|liters?|litres?)\b/.exec(t);
  if (l) return Math.round(Number(l[1]) * 1000);
  return null;
}

/** Whether every word of a product's name, leaving out its size, is in the text. */
function named(text: string, sku: Sku): boolean {
  const have = new Set(words(text).split(" "));
  const need = words(sku.name).split(" ").filter((w) => w && !/^\d+(\.\d+)?(ml|l|cl|oz)?$/.test(w));
  return need.length > 0 && need.every((w) => have.has(w));
}

/** The words left over once a product's own name is taken out, so "Single Malt" isn't read as a single. */
const rest = (text: string, sku: Sku) => {
  const own = new Set(words(sku.name).split(" "));
  return words(text).split(" ").filter((w) => !own.has(w)).join(" ");
};

/** What a Square item most likely is. Product code first, then name and size. The owner confirms every one. */
export function propose(item: Pick<SquareItem, "name" | "variation" | "sku">, skus: Sku[]): Proposal {
  if (item.sku) {
    const hit = skus.find((s) => code(s.code) === code(item.sku as string));
    if (hit) return { target: { kind: "bottle", skuId: hit.id }, why: `Same code, ${hit.code}`, sure: true };
  }
  const text = `${item.name} ${item.variation}`;
  const byName = skus.filter((s) => named(text, s));
  // "Barrel Select Rye" names both Barrel Select and Barrel Select Rye; the longer name is the one meant.
  const longest = Math.max(0, ...byName.map((s) => words(s.name).split(" ").length));
  const best = byName.filter((s) => words(s.name).split(" ").length === longest);
  const size = sizeIn(text);
  const smallest = Math.min(...best.map((s) => s.sizeMl));
  const pour = best.length > 0 && (size !== null ? size < smallest && !best.some((s) => s.sizeMl === size) && size <= 180 : POUR_WORDS.test(rest(text, best[0])));
  if (pour) {
    // A pour comes from the big bottle behind the bar.
    const from = [...best].sort((a, b) => b.sizeMl - a.sizeMl)[0];
    return { target: { kind: "pour", skuId: from.id, ml: size ?? STANDARD_POUR_ML }, why: size ? `Named ${from.name}, ${size} mL` : `Named ${from.name}; check the pour size`, sure: size !== null };
  }
  const sized = size === null ? best : best.filter((s) => s.sizeMl === size);
  if (sized.length === 1) return { target: { kind: "bottle", skuId: sized[0].id }, why: size === null ? "Same name" : "Same name and size", sure: true };
  if (sized.length > 1) return { target: null, why: "More than one product fits. Pick one.", sure: false };
  if (best.length) return { target: null, why: `No ${best[0].name} in that size. Pick one.`, sure: false };
  if (POUR_WORDS.test(words(text))) return { target: null, why: "Looks like a drink. Pick the spirit in it, or ignore it.", sure: false };
  return { target: { kind: "ignore" }, why: "Doesn't name one of your products", sure: false };
}

/** Checks a match the owner picked against their own products. */
export function checkTarget(t: Target, skus: Sku[], itemName: string): Target {
  if (t.kind === "ignore") return { kind: "ignore" };
  const sku = skus.find((s) => s.id === t.skuId);
  if (!sku) throw new InvalidEntry(`Pick one of your products for ${itemName}.`);
  if (t.kind === "bottle") return { kind: "bottle", skuId: sku.id };
  if (!(t.ml > 0) || t.ml > sku.sizeMl) throw new InvalidEntry(`The pour for ${itemName} should be between 1 and ${sku.sizeMl} mL.`);
  return { kind: "pour", skuId: sku.id, ml: Math.round(t.ml * 10) / 10 };
}

/** Reads the form value "bottle:<id>", "pour:<id>" or "ignore". Blank means not decided. */
export function readTarget(value: string, ml: string): Target | null {
  const [kind, skuId] = [value.split(":")[0], value.slice(value.indexOf(":") + 1)];
  if (kind === "ignore") return { kind };
  if (kind === "bottle" && skuId) return { kind, skuId };
  if (kind === "pour" && skuId) return { kind, skuId, ml: ml.trim() ? Number(ml) : NaN };
  return null;
}
export const targetValue = (t: Target | null) => (!t ? "" : t.kind === "ignore" ? "ignore" : `${t.kind}:${t.skuId}`);
export const itemLabel = (i: Pick<SquareItem, "name" | "variation">) => (i.variation && i.variation.toLowerCase() !== "regular" ? `${i.name}, ${i.variation}` : i.name);
