/**
 * What kind of spirits an entry moved, in the columns TTB prints on 5110.40 and 5110.11 and the
 * rows it prints on 5110.28 Part IV. The kind follows the spirits: a still run names it, and it
 * travels with the liquid from receiver to barrel to tank to bottle.
 */
import { type LedgerEvent, round2 } from "../../ledger/model";

/** Columns (b) to (k) of 5110.40 Part I and 5110.11. */
export const COLUMNS = [
  { id: "b", label: "Whisky, 160° and under" },
  { id: "c", label: "Whisky, over 160°" },
  { id: "d", label: "Brandy, 170° and under" },
  { id: "e", label: "Brandy, over 170°" },
  { id: "f", label: "Rum" },
  { id: "g", label: "Gin" },
  { id: "h", label: "Vodka" },
  { id: "i", label: "Alcohol and spirits, 190° and over" },
  { id: "j", label: "Alcohol and spirits, under 190°" },
  { id: "k", label: "Other" },
] as const;
export type ColumnId = (typeof COLUMNS)[number]["id"];

export type Family = "whisky" | "brandy" | "rum" | "gin" | "vodka" | "neutral" | "liqueur" | "cocktail" | "tequila" | "other";

/** The family a person's own words describe: "Bourbon whiskey", "Silver rum", "Apple brandy". */
export function familyOf(spirit: string | null): Family {
  const s = (spirit ?? "").toLowerCase();
  if (!s) return "other";
  if (/liqueur|cordial|flavou?red|amaro|cream\b/.test(s)) return "liqueur";
  if (/cocktail|ready.to.drink|\brtd\b|mixed drink/.test(s)) return "cocktail";
  if (/tequila|mezcal/.test(s)) return "tequila";
  if (/brandy|cognac|grappa|eau.de.vie|applejack|calvados|pisco/.test(s)) return "brandy";
  if (/whisk|bourbon|\brye\b|scotch|\bmalt\b|moonshine/.test(s)) return "whisky";
  if (/\brum\b|cane|agricole|ōkolehao rum/.test(s)) return "rum";
  if (/\bgin\b|genever/.test(s)) return "gin";
  if (/vodka/.test(s)) return "vodka";
  if (/neutral|\bgns\b|alcohol|high wines/.test(s)) return "neutral";
  return "other";
}

/** The form's column for a spirit distilled at `distilledAt` proof. With no still proof on record it takes the lower class. */
export function columnOf(spirit: string | null, distilledAt: number | null): ColumnId {
  switch (familyOf(spirit)) {
    case "whisky":
      return (distilledAt ?? 0) > 160 ? "c" : "b";
    case "brandy":
      return (distilledAt ?? 0) > 170 ? "e" : "d";
    case "rum":
      return "f";
    case "gin":
      return "g";
    case "vodka":
      return "h";
    case "neutral":
      return (distilledAt ?? 0) >= 190 ? "i" : "j";
    default:
      return "k";
  }
}

export type SpiritKind = { spirit: string | null; distilledAt: number | null };
type Held = SpiritKind & { wineGallons: number };

const EMPTY = 0.5;

/** What each entry moved. A tank holding two families at once reads as a blend, which goes to the reviewer as Other. */
export function kindsOf(events: LedgerEvent[]): Map<string, SpiritKind> {
  const out = new Map<string, SpiritKind>();
  const held = new Map<string, Held>();
  const batchSpirit = new Map<string, string>();
  const none: SpiritKind = { spirit: null, distilledAt: null };
  const ordered = [...events].sort((a, b) => a.happenedAt.getTime() - b.happenedAt.getTime() || a.recordedAt.getTime() - b.recordedAt.getTime());
  for (const e of ordered) {
    const named = (e.data?.spirit as string | undefined) || null;
    if (named && e.batchId) batchSpirit.set(e.batchId, named);
    const from = e.fromHolder ? held.get(e.fromHolder) : undefined;
    const to = e.toHolder ? held.get(e.toHolder) : undefined;
    let kind: SpiritKind;
    if (e.type === "reversal") kind = out.get(e.reverses ?? "") ?? none;
    else if (e.type === "distilled") kind = { spirit: named ?? (e.batchId ? (batchSpirit.get(e.batchId) ?? null) : null), distilledAt: e.proof };
    else if (e.type === "opening") kind = { spirit: named, distilledAt: (e.data?.distilledAt as number | undefined) ?? null };
    else kind = { spirit: named ?? from?.spirit ?? to?.spirit ?? null, distilledAt: from?.distilledAt ?? to?.distilledAt ?? null };
    out.set(e.id, kind);
    if (from && e.fromHolder) held.set(e.fromHolder, { ...from, wineGallons: from.wineGallons - e.wineGallons });
    if (e.toHolder && e.wineGallons > 0) {
      const now = to && to.wineGallons > EMPTY ? to : null;
      const total = (now?.wineGallons ?? 0) + e.wineGallons;
      held.set(e.toHolder, {
        wineGallons: total,
        spirit: !now || !now.spirit || familyOf(now.spirit) === familyOf(kind.spirit) ? (kind.spirit ?? now?.spirit ?? null) : "Blend",
        distilledAt: !now || now.distilledAt === null || kind.distilledAt === null ? (kind.distilledAt ?? now?.distilledAt ?? null) : round2((now.distilledAt * now.wineGallons + kind.distilledAt * e.wineGallons) / total),
      });
    }
  }
  return out;
}

/** The 5110.28 Part IV row for a spirit made here. */
export function processingRow(k: SpiritKind): string {
  switch (familyOf(k.spirit)) {
    case "neutral":
      return "49";
    case "whisky":
      return (k.distilledAt ?? 0) > 160 ? "56" : "55";
    case "brandy":
      return (k.distilledAt ?? 0) > 170 ? "58" : "57";
    case "rum":
      return "60a";
    case "gin":
      return "61";
    case "vodka":
      return "62";
    case "liqueur":
      return "63";
    case "cocktail":
      return "64";
    case "tequila":
      return "65";
    default:
      return "66";
  }
}

/** The 5110.40 Part III row for a whisky. Kinds the form doesn't print are written in on row 5. */
export function whiskyRow(spirit: string | null): "1" | "2" | "3" | "4" | "5" {
  const s = (spirit ?? "").toLowerCase();
  if (/bourbon/.test(s)) return "1";
  if (/\bcorn\b/.test(s)) return "2";
  if (/\brye\b/.test(s)) return "3";
  if (/\blight\b/.test(s)) return "4";
  return "5";
}

/** The 5110.40 Part IV row for a brandy: grape or other, neutral at 170 proof and up. */
export function brandyRow(k: SpiritKind): "1" | "2" | "3" | "4" {
  const grape = /grape|cognac|pisco|grappa|wine/.test((k.spirit ?? "").toLowerCase());
  const neutral = (k.distilledAt ?? 0) >= 170;
  return grape ? (neutral ? "3" : "1") : neutral ? "4" : "2";
}
