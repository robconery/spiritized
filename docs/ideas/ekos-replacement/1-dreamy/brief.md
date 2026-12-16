# Brief 1, Dreamy: the distillery back office that runs itself

Rewritten Dec 16, 2026 for craft distilleries. The brewery version is in `breweries/`.

**Who it's for:** the distillery owner who files their own TTB reports (like Rob's friend), and outside bookkeepers who serve several craft beverage producers.

**The one thing it does:** agents do the month-end work (reconcile tasting room and shop sales to case goods, turn supplier invoices into receipts, check barrel regauges, draft the three TTB reports and the excise return) and hand a person a draft to approve.

**Why they pay:** the founding membership from `offer.md`; bookkeepers use it free and bring clients. Promise and Proof Guarantee as in `offer.md`.

**Core screen:** the agent inbox. A header with the month, the three account balances and days until the 15th. Cards from Reconciler ("Tasting room sold 14 bottles of Barrel Select on Square; case goods show 12 removed"), Capture (a grain supplier invoice PDF made into a receipt, 2 lines to check), Warehouse ("Barrel 218 lost 9% on regauge, twice the average for its age"), Close (5110.11 draft ready, one flagged line). Each card shows source, rows used, proposed change, Approve, Edit, Reject. A side list of other producers for a bookkeeper.

**Three features in:**
1. **Agent inbox** with approve, edit, reject, source and rows used.
2. **Month-end approval email** preview: "November is ready to close. 2 exceptions, both explained. Estimated excise $X. Approve?" (spirits at $2.70 a proof gallon for the first 100,000).
3. **Multi-producer list** for a bookkeeper, with each month's state.

**Price and channel:** founding tiers; bookkeepers free.

**First user action:** approve one Reconciler draft.

**Moment of delight:** approving the last draft and watching the month flip to "ready to close" with the three reports attached.
