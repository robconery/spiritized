# Which entries go on which TTB line

For the compliance reviewer (D-005, D-042). The printed lines are in `src/core/reports/model/forms.ts`, the mapping in `src/core/reports/model/index.ts`, and a hand-worked month in `src/core/reports/reports.spec.ts`. Until a person has reviewed this, every month page says "Expert review pending". After a review, set `reviewedBy` in `MAPPING` to the reviewer's name and the date, and change `version` when a line changes.

Forms used, as published on December 25, 2026: [5110.40 (09/2025)](https://www.ttb.gov/images/pdfs/forms/f511040.pdf), [5110.11 (01/2009)](https://www.ttb.gov/images/pdfs/forms/f511011.pdf), [5110.28 (03/2016)](https://www.ttb.gov/images/pdfs/forms/f511028.pdf), [5000.24sm (12/2026)](https://www.ttb.gov/images/pdfs/forms/f500024sm.pdf).

| Form | Line | What feeds it |
| --- | --- | --- |
| 5110.40 I | 9 | Spirits moved from production straight to processing |
| | 11 | Barrels filled from production |
| | 14 | Lines 1 to 13, so spirits count as produced when they leave production |
| | 17(b) | Proof gallons left in production, in March, June, September and December only |
| 5110.40 II | 8 | Neutral spirits at 190° and over, material to be written in |
| 5110.40 III | 1 to 5 | Whisky from lines 9 and 11 by kind. A barrel's first fill is new cooperage, a later one used; straight to processing is "deposited in tanks" |
| 5110.40 IV | 1 to 4 | Brandy by kind; neutral at 170° and over |
| 5110.40 VI | 1 to 6, 9, 15 | Pounds and gallons entered with each mash |
| 5110.11 | 1, 23 | Proof gallons in barrels at the start and end of the month |
| | 2 | Barrels filled |
| | 5 | Regauge gains, and stock found after the ledger began |
| | 17 | Barrels dumped, at the dump gauge |
| | 22 | Losses found at a regauge or a dump gauge |
| 5110.28 I | 1, 25 | Bulk spirits in tanks |
| | 2 | From storage and from production |
| | 7 | Gains and found stock |
| | 9, 28 | Bottling runs, at label proof and full bottles |
| | 24 | Bottling and tank losses |
| 5110.28 II | 27, 46 | Bottled goods in bond |
| | 33 | Bottles removed taxpaid |
| | 44 | Losses of bottled goods |
| 5110.28 IV | 49 to 66 | (b) spirits dumped into processing and (d) bottles filled in wine gallons, by kind |
| 5000.24sm | 9 | Taxpaid proof gallons at the rates in force, $2.70 on the first 100,000 a calendar year |

## Questions for the reviewer

1. Line 22 of 5110.11 only takes losses found at withdrawal, at a dump for mingling, or when storage tanks are emptied or inventoried (footnote 5). Proofline posts the loss when a barrel is regauged and the back office accepts it. Should a regauge in the middle of aging wait until the dump?
2. Is it right that losses in the production account appear on no line of 5110.40?
3. Values go in to two decimals. Does TTB want tenths?
4. A whisky with no still proof on record goes in the "160° and under" column. Is that a safe default?
5. Is "deposited in tanks" the right column for whisky sent straight to processing?
6. Which row should flavored and blended products take when the base spirit is ours? Today they follow the words in the spirit's name.
