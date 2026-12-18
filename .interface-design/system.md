# Proofline design system

## Direction
The still house at golden hour. Limestone floor, barrel-char ink, polished copper for the one act that matters, spirit amber for liquid. Warm, tactile and calm: things answer the hand (lift on hover, press on click) but nothing moves for its own sake.

## Tokens (src/app/globals.css)
- Ground `paper` #f3f1ec · card #fffefb · sunk #ebe7e0 · lines rgba(44,30,18,.09/.17)
- Ink #1a1511 → ink-2 #48403a → ink-3 #6d645b → ink-4 #a2998f
- `char` #1b1410: dark bands, floor screen, heroes, agent chips
- `accent` copper #b84d1c (hover mixes toward `copper-hi` #e07a45): primary action only
- `spirit` #e9a43c / `spirit-2` #c97c18: liquid, proof gallons on dark, flags and "gauge waiting"
- good #3c6a34 · warn #965705 · bad #ae321e

## Type
- Display: Fraunces Variable, `SOFT` 70, weight 600, tracking −0.025 to −0.035em. Page titles 32–36px in the app, 56–80px on public heroes.
- UI and numbers: Geist Variable; `num` = tabular, slashed zero. No monospace outside code.
- Labels (`lbl`): 12.5px/500 ink-3, sentence case.

## Depth and shape
- Layered shadows only (`shadow-lift`, `shadow-lift-hi` on hover). Cards 18px radius, fields 12px, buttons and chips fully round.
- `btn-primary`: copper with inset top highlight and a copper glow (`shadow-copper`); hover lifts 1px; press scales 0.97.
- `card-link`: lifts 2px on hover.

## Signature
- `Vessel` (src/components/app/vessel.tsx): glass tube with amber liquid, moving meniscus, `fill` 0–1. Used for account balances, floor vessels (as a tile-wide liquid at 25–35% opacity), barrel fill, pricing tiers.
- Stamps (`stamp`, `stamp-land`): Approved on approve, All clear on an empty inbox, Ready to close, the Proof Guarantee.

## Motion
- Ease `--ease-out-soft` cubic-bezier(.23,1,.32,1); spring `--ease-spring` for small playful moves (logo tilt, nav indicator, floor plus button).
- Page content rises once on load (`rise`, 10px). Liquid pours in once. Reduced motion stops everything.
