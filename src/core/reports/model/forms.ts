/**
 * The four TTB forms as printed: revision, parts, line numbers and wording, in form order.
 * Read from the forms TTB publishes on December 25, 2026 (D-042). Which entries feed which line
 * is in index.ts, and waits for a distilled spirits compliance reviewer (D-005).
 */
export type ReportId = "5110.40" | "5110.11" | "5110.28" | "5000.24";

export type FormLine = { no: string; label: string; total?: string };

/** Which version of the line mapping made a packet, and who has reviewed it. Only a real review sets `reviewedBy`. */
export const MAPPING: { version: string; reviewedBy: string | null } = { version: "2026-12-25", reviewedBy: null };

export const REVISIONS: Record<ReportId, { revision: string; url: string }> = {
  "5110.40": { revision: "TTB F 5110.40 (09/2025)", url: "https://www.ttb.gov/images/pdfs/forms/f511040.pdf" },
  "5110.11": { revision: "TTB F 5110.11 (01/2009)", url: "https://www.ttb.gov/images/pdfs/forms/f511011.pdf" },
  "5110.28": { revision: "TTB F 5110.28 (03/2016)", url: "https://www.ttb.gov/images/pdfs/forms/f511028.pdf" },
  "5000.24": { revision: "TTB F 5000.24sm (12/2026)", url: "https://www.ttb.gov/images/pdfs/forms/f500024sm.pdf" },
};

const lines = (text: string): FormLine[] =>
  text
    .trim()
    .split("\n")
    .map((l) => {
      const [no, label, total] = l.split("|").map((x) => x.trim());
      return total ? { no, label, total } : { no, label };
    });

export const PRODUCTION_PART_1 = lines(`
1 | Withdrawn for tax payment
2 | Withdrawn for use of U.S.
3 | Withdrawn for hospital, scientific, or educational use
4 | Withdrawn for export
5 | Withdrawn for transfer to foreign trade zone
6 | Withdrawn for transfer to CMBW
7 | Withdrawn for use as supplies on vessels or aircraft
8 | Withdrawn for use in wine production
9 | Entered in processing account
10 | Entered for transfer in bond
11 | Entered in storage account
12 | Withdrawn for research, development, or testing
13 | (blank line on the form)
14 | Produced | Lines 1 through 13
15 | Received for redistillation
16 | (blank line on the form)
17(a) | Physical inventory, end of calendar quarter: received for redistillation
17(b) | Physical inventory, end of calendar quarter: unfinished spirits
`);

export const STORAGE = lines(`
1 | On hand first of month
2 | Deposited in bulk storage
3 | Received from Customs custody
4 | Returned to bulk storage
5 | Gains (written in)
6 | Total | Lines 1 through 5
7 | Taxpaid
8 | Withdrawn for use of the United States
9 | Withdrawn for hospital, scientific, educational use
10 | Withdrawn for export
11 | Withdrawn for transfer to foreign-trade zone
12 | Withdrawn for transfer to CMBW
13 | Withdrawn for use as supplies on vessels and aircraft
14 | Withdrawn for transfer to bonded winery
15 | Withdrawn for transfer to CBW
16 | Withdrawn for research, development, or testing
17 | Transferred to processing account
18 | Transferred to production account
19 | Transferred to other bonded premises
20 | Destroyed
21 | (blank line on the form)
22 | Other losses
23 | On hand end of month
24 | Total | Lines 7 through 23
`);

export const PROCESSING_BULK = lines(`
1 | On hand first of month
2 | Received (other than line 3)
3 | Alcohol for fuel use received from Customs custody
4 | Alcohol, flavor, materials dumped
5 | Wine mixed with spirits
6 | Dumped for further processing
7 | Gains
8 | Total | Lines 1 through 7
9 | Bottled or packaged
10 | Wine mixed with spirits
11 | Used for denaturation
12 | Transferred in bond
13 | Withdrawn tax determined
14 | Withdrawn free of tax: for U.S., hospital, scientific, or educational use
15 | Withdrawn without payment of tax: for addition to wine
16 | For exportation and transfer to C.B.W.
17 | Transferred to production account for redistillation
18 | Withdrawn for research, development, or testing (including Gov. samples)
19 | Destroyed
20 | Used for redistillation
21 | (blank line on the form)
22 | (blank line on the form)
23 | (blank line on the form)
24 | Losses
25 | On hand end of month
26 | Total | Lines 9 through 25
`);

export const PROCESSING_FINISHED = lines(`
27 | On hand first of month
28 | Bottled or packaged
29 | Received
30 | Inventory overages
31 | Total | Lines 27 through 30
32 | Transferred in bond
33 | Withdrawn tax determined
34 | Withdrawn free of tax: for U.S. hospital, scientific, or educational use
35 | Withdrawn without payment of tax: for addition to wine
36 | For exportation, vessels, and aircraft, and transfer to C.B.W.
37 | Transferred to production account for redistillation
38 | Withdrawn for research, development, or testing (including Gov. samples)
39 | Destroyed
40 | Dumped for further processing
41 | (blank line on the form)
42 | (blank line on the form)
43 | (blank line on the form)
44 | Recorded losses
45 | Inventory shortages
46 | On hand end of month
47 | Total | Lines 32 through 46
`);

export const PROCESSING_KINDS = lines(`
49 | Alcohol and neutral spirits (other than vodka)
50 | Blended straight whiskey
51a | Blended whiskey with neutral spirits
51b | Blended whiskey with light whiskey
52 | Blended light whiskey
53 | Any other blends of 100% whiskey
54a | Imported whiskey: Scotch
54b | Imported whiskey: Canadian
54c | Imported whiskey: Irish and others
55 | Domestic whiskey distilled at 160° and under
56 | Domestic whiskey distilled at over 160°
57 | Brandy distilled at 170° and under
58 | Brandy distilled at over 170°
59a | Spirits (rum): Puerto Rican
59b | Spirits (rum): Virgin Islands
60a | Rum: domestic
60b | Rum: other imported
61 | Gin
62 | Vodka
63 | Cordials, liqueurs, and specialties
64 | Cocktails and mixed drinks
65 | Tequila
66 | (blank line on the form)
67 | Total | Lines 49 through 66
`);

/** 5110.40 Part VI, the materials a craft distillery mashes, by the form's row. */
export const MATERIALS = {
  corn: { no: "1", label: "Corn", unit: "lb" },
  rye: { no: "2", label: "Rye", unit: "lb" },
  malt: { no: "3", label: "Malt", unit: "lb" },
  wheat: { no: "4", label: "Wheat", unit: "lb" },
  sorghum: { no: "5", label: "Sorghum grain", unit: "lb" },
  barley: { no: "6", label: "Barley", unit: "lb" },
  grape: { no: "9", label: "Grape", unit: "lb" },
  molasses: { no: "15", label: "Molasses", unit: "gal" },
} as const;
export type MaterialId = keyof typeof MATERIALS;

export const EXCISE_LINES = lines(`
9 | Distilled spirits
17 | Total tax liability | Lines 9 through 16
18 | Adjustments increasing amount due (Schedule A)
19 | Gross amount due | Line 17 plus line 18
20 | Adjustments decreasing amount due (Schedule B)
21 | Amount to be paid with this return | Line 19 minus line 20
`);
