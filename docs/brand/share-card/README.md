# Share card and screenshots

`public/og.jpg` (1200×630) is the card links to Proofline show on X, Facebook, LinkedIn, Slack and iMessage. The Open Graph and Twitter tags are in `src/app/layout.tsx` (D-040).

To rebuild it:
1. Sign in locally, open the sample distillery, and take screenshots of `/app`, `/app/close/<month>` and `/app/barrels` at 1440 wide (2560×1600 with `zoom` 1.778 for crisp pixels), and `/app/floor` and `/app` at 390 wide. Hide the "Hook up my AI" banner, the "Sample data" chip and the Help button first.
2. Put them in `shots/` next to these files as `inbox.png`, `close.png`, `barrels.png`, `floor.png`, `phone-inbox.png`, and copy in `assets/`: the Fraunces and Geist woff2 files from `node_modules/@fontsource-variable/` and `public/brand/proofline-logo-dark.webp`.
3. Serve the folder, open `card.html` at 1200×630 (or 2400×1260 with `zoom: 2`) and `shot.html?v=inbox|close|barrels|floor` at 1200×750 (2400×1500 with `zoom: 2`), and screenshot.
4. Resize the card to 1200×630 JPEG (quality 90) as `public/og.jpg`.
