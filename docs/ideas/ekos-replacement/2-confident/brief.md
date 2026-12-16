# Brief 2, Confident: the whole distillery on one ledger

Rewritten Dec 16, 2026 for craft distilleries. This is the direction Rob chose (D-001). The brewery version is in `breweries/`.

**Who it's for:** a mid-size craft distillery: the distiller on the floor, the owner at the desk, whoever closes the month.

**The one thing it does:** runs the distillery from one append-only ledger, so the still house, the barrels, the bottling line, the costs and the TTB reports always agree, and any number opens the entries behind it.

**Why they pay:** the `offer.md` stack: the whole product, last filed reports reproduced before cutover, cutover done with them, price locked three years, free bookkeeper seat, barrel labels on day one, Proof Guarantee.

**Core screen:** two halves of one product.
- *Floor (phone):* today's vessels and barrels. A still run with heads, hearts and tails cuts (volume, proof, proof gallons). Gauge a barrel (wine gallons, proof, temperature to proof gallons). Scan a barrel to fill, regauge or dump it. Works offline; an outbox count shows unsent entries.
- *Desk (laptop):* the month's close. The three account balances (production, storage, processing) with transfers between them, drafts of 5110.40, 5110.11 and 5110.28 updating live, the close checklist, every line opening its events.

**Three features in (for the prototype):**
1. **Still run with cuts** on the floor app, posting hearts to the production account.
2. **Barrel fill, regauge and dump** by scan, moving proof gallons production to storage to processing.
3. **Period close with traced TTB lines** across the three reports.

**Price and channel:** founding membership (`offer.md`), friend free, their network next.

**First user action:** on first sign-in, the sample distillery: a wash in the fermenters, a still run due, barrels aging, a month ready to close. They log the hearts cut of today's run.

**Moment of delight:** filling a barrel in airplane mode, reconnecting, and watching the storage report's "entered into storage" line go up by that barrel's proof gallons on the desk.
