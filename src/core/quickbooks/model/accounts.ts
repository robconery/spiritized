/** Which QuickBooks account each kind of Proofline entry goes to. Proposed from the chart, confirmed once by a person. */
import { InvalidEntry } from "../../ledger/model";

export type Account = { id: string; name: string; type: string; subType: string | null };
export type AccountKey = "sales" | "receivable" | "payable" | "materials" | "finished" | "cogs" | "exciseExpense" | "excisePayable";
export type Mapping = Record<AccountKey, string>;

/** `types` are Intuit's AccountType values. `words` rank the accounts of those types; `create` is what to add when there is none. */
export const ACCOUNT_KEYS: Record<AccountKey, { label: string; use: string; types: string[]; words: RegExp[]; create: string }> = {
  sales: { label: "Sales income", use: "The income on every invoice", types: ["Income"], words: [/spirit|bottle|product/i, /sales/i, /income|revenue/i], create: "an Income account named Spirits sales" },
  receivable: { label: "Accounts receivable", use: "What customers owe. QuickBooks posts invoices to its own receivables account by itself", types: ["Accounts Receivable"], words: [/receivable|a\/r/i], create: "an Accounts receivable account" },
  payable: { label: "Accounts payable", use: "What you owe suppliers", types: ["Accounts Payable"], words: [/payable|a\/p/i], create: "an Accounts payable account" },
  materials: { label: "Raw materials inventory", use: "Supplier bills, unless a line names another account", types: ["Other Current Asset"], words: [/raw|material|grain/i, /inventory|stock/i], create: "an Other current asset account named Raw materials inventory" },
  finished: { label: "Finished goods inventory", use: "Goes down when bottles are sold", types: ["Other Current Asset"], words: [/finished|bottled|case goods/i, /inventory|stock/i], create: "an Other current asset account named Finished goods inventory" },
  cogs: { label: "Cost of goods sold", use: "The month's cost of the bottles that left", types: ["Cost of Goods Sold"], words: [/cost of goods/i, /cogs|cost of sales/i], create: "a Cost of goods sold account" },
  exciseExpense: { label: "Excise tax expense", use: "The month's federal excise", types: ["Expense", "Other Expense", "Cost of Goods Sold"], words: [/excise/i, /tax/i], create: "an Expense account named Federal excise tax" },
  excisePayable: { label: "Excise tax payable", use: "Excise owed until you pay it in Pay.gov", types: ["Other Current Liability"], words: [/excise/i, /ttb|alcohol/i], create: "an Other current liability account named Excise tax payable" },
};
export const KEYS = Object.keys(ACCOUNT_KEYS) as AccountKey[];

/** The accounts someone may pick for a key. */
export const choicesFor = (key: AccountKey, chart: Account[]) => chart.filter((a) => ACCOUNT_KEYS[key].types.includes(a.type));

/** The account that fits each key best. Null when nothing fits well enough to guess. */
export function proposeMapping(chart: Account[]): Record<AccountKey, string | null> {
  const out = {} as Record<AccountKey, string | null>;
  for (const key of KEYS) {
    const all = choicesFor(key, chart);
    const hit = ACCOUNT_KEYS[key].words.map((w) => all.find((a) => w.test(a.name))).find(Boolean);
    // With one account of the type there is nothing else it could be. A tax account needs its name to match.
    const only = all.length === 1 && !key.startsWith("excise") ? all[0] : null;
    out[key] = (hit ?? only)?.id ?? null;
  }
  return out;
}

export function checkMapping(chosen: Partial<Record<AccountKey, string>>, chart: Account[]): Mapping {
  const out = {} as Mapping;
  for (const key of KEYS) {
    const a = choicesFor(key, chart).find((x) => x.id === chosen[key]);
    if (!a) throw new InvalidEntry(`Pick the account for ${ACCOUNT_KEYS[key].label.toLowerCase()}. If there isn't one, add ${ACCOUNT_KEYS[key].create} in QuickBooks, then read the accounts again.`);
    out[key] = a.id;
  }
  if (out.exciseExpense === out.cogs) throw new InvalidEntry("Use a separate account for excise, so it doesn't mix with the cost of the bottles.");
  return out;
}

/** The account a supplier bill line goes to: the one named on the line when QuickBooks has it, else raw materials. */
export function lineAccount(named: string | undefined, mapping: Mapping, chart: Account[]): string {
  const want = named?.trim().toLowerCase();
  const hit = want ? chart.find((a) => a.name.toLowerCase() === want && ["Expense", "Other Expense", "Cost of Goods Sold", "Other Current Asset", "Fixed Asset"].includes(a.type)) : undefined;
  return hit?.id ?? mapping.materials;
}
