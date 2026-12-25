import Link from "next/link";
import { cookies } from "next/headers";
import { ItemMatch, KeepForm, RunButton } from "@/components/app/connect-client";
import { ConnectCard, ConnectionFoot, NotSwitchedOn, Notice } from "@/components/app/connect-ui";
import { Empty, Field, PageHead, day, time } from "@/components/app/fields";
import { money } from "@/core/plant/model";
import { itemLabel, propose, STANDARD_POUR_ML, targetValue } from "@/core/square/model/mapping";
import { suggestMode } from "@/core/square/model/shelf";
import type { SquareSetup } from "@/core/square/queries";
import { wire } from "@/wiring";
import { type MemberContext, requirePermission } from "../../../lib/company";
import { NOTICE_COOKIE } from "../../../lib/connect";
import { checkSquareAction, confirmSquareAction, readSquareAction } from "../actions";

export const metadata = { title: "Square" };
const STALE_MS = 2 * 60_000;

export default async function Square() {
  const m = await requirePermission("approve");
  const app = wire();
  const env = app.connectionEnv.square;
  const c = env ? await app.connectionLookup.forOrg(m.org.id, "square") : null;
  const connected = c && c.env === env;
  const setup = connected ? await app.squareSetup.setup(m.org.id, c.externalId) : null;
  const live = Boolean(connected && !c.broken && setup?.confirmedAt);
  const notice = (await cookies()).get(NOTICE_COOKIE)?.value;
  const now = app.now();

  return (
    <div>
      <Link href="/app/connections" className="inline-flex min-h-11 items-center text-sm text-ink-3 hover:text-accent">
        Connections
      </Link>
      <PageHead title="Square" sub={live ? (setup?.pulledTo ? `Last checked ${time(setup.pulledTo)}` : "Waiting for the first check") : "Tasting-room sales, counted against your bottles."}>
        {live && (
          <RunButton action={checkSquareAction} busy="Checking Square…" auto={!setup?.pulledTo || now.getTime() - setup.pulledTo.getTime() > STALE_MS}>
            Check now
          </RunButton>
        )}
      </PageHead>
      {notice && <Notice tone="bad">{notice}</Notice>}

      {!env ? (
        <NotSwitchedOn
          name="Square"
          meanwhile={
            <>
              Until then, move bottles and count the shelf on{" "}
              <Link href="/app/connections/square/shelf" className="font-medium text-accent underline underline-offset-2">
                the tasting room page
              </Link>
              , or{" "}
              <Link href="/app/inputs" className="font-medium text-accent underline underline-offset-2">
                import a sales file
              </Link>
              .
            </>
          }
        />
      ) : !connected || c.broken ? (
        <>
          {connected && c.broken && (
            <Notice tone="bad" title="Square is disconnected">
              {c.broken} Sales since then are picked up as soon as it&apos;s back.
            </Notice>
          )}
          <ConnectCard
            provider="square"
            name="Square"
            title={connected ? "Pick up where it stopped" : "Let Square do the counting"}
            points={["Every bottle and pour sold comes off your stock within minutes. Refunded bottles go back.", "You check what each Square item is before anything is counted.", "Proofline can only read your items, orders, payments and locations. It can't take payments or change anything in Square."]}
            canSetup={m.can("setup")}
            again={Boolean(connected)}
          />
        </>
      ) : !setup ? (
        <section className="card mt-6 max-w-2xl p-6">
          <h2 className="font-serif text-xl font-semibold">Square is connected</h2>
          <p className="mt-2 mb-4 text-sm text-ink-2">Its items and locations haven&apos;t been read yet.</p>
          <RunButton action={readSquareAction} busy="Reading Square…" className="btn-primary" auto>
            Read items and locations
          </RunButton>
        </section>
      ) : (
        <>
          {live ? <Live m={m} setup={setup} /> : null}
          <Setup m={m} setup={setup} live={live} />
        </>
      )}
      {connected && !c.broken && <ConnectionFoot provider="square" name="Square" c={c} canSetup={m.can("setup")} account="Square merchant" />}
    </div>
  );
}

/** What Square has sent lately, and what is stuck on a match. */
async function Live({ m, setup }: { m: MemberContext; setup: SquareSetup }) {
  const app = wire();
  const [recent, waiting] = await Promise.all([app.squareOrders.recent(m.org.id, 12), app.squareOrders.waiting(m.org.id, 200)]);
  const name = new Map(m.plant.skus.map((s) => [s.id, s.name]));
  const stuck = new Map<string, number>();
  for (const o of waiting) for (const l of o.lines) if (!l.target) stuck.set(l.name, (stuck.get(l.name) ?? 0) + l.qty);
  return (
    <>
      {stuck.size > 0 && (
        <Notice tone="warn" title={`${stuck.size} item${stuck.size === 1 ? "" : "s"} sold on Square ${stuck.size === 1 ? "has" : "have"} no match yet`}>
          {[...stuck].slice(0, 4).map(([n, q]) => `${n} (${q})`).join(", ")}
          {stuck.size > 4 && ` and ${stuck.size - 4} more`}. Match them below and these sales are counted.
        </Notice>
      )}
      <section aria-labelledby="sales-h" className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5 pb-3 sm:px-6">
          <h2 id="sales-h" className="font-serif text-lg font-semibold">
            Latest sales
          </h2>
          <Link href={setup.mode === "shelf" ? "/app/connections/square/shelf" : "/app"} className="text-sm font-medium text-accent hover:text-accent-2">
            {setup.mode === "shelf" ? "See the shelf" : "See the drafts in your inbox"}
          </Link>
        </div>
        {recent.length ? (
          <ul>
            {recent.map((o) => (
              <li key={o.orderId} className="flex items-start gap-4 border-t border-line px-5 py-3 text-sm sm:px-6">
                <span className="num w-14 shrink-0 text-ink-3">{day(`${o.soldOn}T22:00:00Z`)}</span>
                <span className="min-w-0 flex-1 space-y-1.5 sm:space-y-0.5">
                  {o.lines.map((l) => (
                    <span key={`${l.kind}${l.uid}`} className="block sm:flex sm:justify-between sm:gap-3">
                      <span className="block min-w-0">
                        <span className="num">{l.qty}</span> × {l.name}
                      </span>
                      <span className="block text-[13px] text-ink-3 sm:shrink-0 sm:text-right sm:text-sm">
                        {o.state !== "COMPLETED" ? "voided" : !l.target ? <span className="font-medium text-warn">no match yet</span> : l.target.kind === "ignore" ? "ignored" : l.kind === "return" ? (l.target.kind === "bottle" ? "refunded, back in stock" : "refunded, already poured") : l.target.kind === "pour" ? `${Math.round(l.qty * l.target.ml)} mL ${name.get(l.target.skuId) ?? ""}` : (name.get(l.target.skuId) ?? "")}
                      </span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="px-5 pb-5 sm:px-6">
            <Empty title="No sales yet">Sales on or after {day(`${setup.startsOn}T22:00:00Z`)} show up here within minutes of being paid.</Empty>
          </div>
        )}
      </section>
    </>
  );
}

/** Locations, where bottles come from, and what each item is. Confirmed by the owner. */
async function Setup({ m, setup, live }: { m: MemberContext; setup: SquareSetup; live: boolean }) {
  const app = wire();
  const canSetup = m.can("setup");
  if (!canSetup) return live ? null : <Notice tone="idle">An owner has to check the Square items before sales are counted.</Notice>;
  const [items, events] = await Promise.all([app.squareSetup.items(m.org.id, setup.merchantId), app.ledgerReader.forOrg(m.org.id)]);
  const mode = setup.mode ?? suggestMode(m.plant.facilities, events);
  const rooms = m.plant.facilities.filter((f) => f.kind === "tasting_room");
  const guess = mode === "shelf" ? (rooms.length === 1 ? rooms[0].id : m.facility?.id) : m.facility?.id;
  const active = setup.locations.filter((l) => l.active || l.facilityId);
  // The one location, or the only one that calls itself a tasting room.
  const likely = active.length === 1 ? active : active.filter((l) => /tasting|bar\b/i.test(l.name));
  const products = m.plant.skus.map((s) => ({ id: s.id, name: s.name, size: `${s.sizeMl} mL` }));
  const rows = items.map((i) => {
    const p = propose(i, m.plant.skus);
    const t = i.target ?? p.target;
    const group = i.target ? (i.target.kind === "ignore" ? "ignored" : "matched") : !p.target || (!p.sure && p.target.kind !== "ignore") ? "check" : p.target.kind === "ignore" ? "ignored" : "matched";
    return { id: i.variationId, name: itemLabel(i), price: i.priceCents === null ? null : money(i.priceCents), why: i.target ? "Confirmed" : p.why, value: targetValue(t), ml: t?.kind === "pour" ? t.ml : STANDARD_POUR_ML, group };
  });
  const groups = [
    { id: "check", title: "Check these", sub: "Proofline wasn't sure. Sales of an undecided item wait until you pick." },
    { id: "matched", title: "Matched", sub: "Look them over once." },
    { id: "ignored", title: "Ignored", sub: "These don't name one of your products. A cocktail in here? Pick the spirit in it as a pour." },
  ].map((g) => ({ ...g, rows: rows.filter((r) => r.group === g.id) }));
  const today = app.now().toISOString().slice(0, 10);

  const form = (
    <KeepForm action={confirmSquareAction} submit={live ? "Save changes" : "Confirm and start counting"} buttonClass="btn-primary w-full sm:w-auto" note={live ? "Changes apply to sales from now on." : undefined} className="mt-5 space-y-6">
      <section aria-labelledby="where-h" className="card p-5 sm:p-6">
        <h3 id="where-h" className="font-serif text-lg font-semibold">
          Where the bottles come from
        </h3>
        <fieldset className="mt-4 grid gap-3 md:grid-cols-2">
          <legend className="sr-only">Where the bottles come from</legend>
          <Mode value="shelf" checked={mode === "shelf"} title="From tasting-room stock" text="You move bottles out of bond first and pay the excise on the move. Sales come off that stock and add no tax." />
          <Mode value="bond" checked={mode === "bond"} title="Straight from bond" text="Bottles leave bond when they sell. The Reconciler drafts the taxpaid removal and you approve it." />
        </fieldset>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {active.map((l) => (
            <Field key={l.id} label={`Square location: ${l.name}`} hint={l.timezone.replace(/_/g, " ")}>
              <select name={`loc_${l.id}`} defaultValue={l.facilityId ?? (!setup.confirmedAt && likely.length === 1 && likely[0].id === l.id ? (guess ?? "") : "")} className="field">
                <option value="">Don&apos;t count sales here</option>
                {m.plant.facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </Field>
          ))}
          <Field label="Count sales from" hint="Pick a day you know the stock was right.">
            <input name="startsOn" type="date" required defaultValue={setup.startsOn ?? (mode === "bond" ? `${today.slice(0, 7)}-01` : today)} className="field num" />
          </Field>
        </div>
      </section>

      <section aria-labelledby="items-h" className="card p-5 sm:p-6">
        <h3 id="items-h" className="font-serif text-lg font-semibold">
          What each item is
        </h3>
        {!rows.length && (
          <div className="mt-4">
            <Empty title="No items in Square yet">Add what you sell in Square, then read the items again.</Empty>
          </div>
        )}
        {groups
          .filter((g) => g.rows.length)
          .map((g) => (
            <details key={g.id} open={g.id !== "ignored"} className="group mt-5 first-of-type:mt-3">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
                <svg aria-hidden viewBox="0 0 24 24" className="size-4 text-ink-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path d="M9 6l6 6-6 6" />
                </svg>
                <span className="font-semibold">{g.title}</span>
                <span className={`num rounded-full px-2 py-0.5 text-xs font-medium ${g.id === "check" ? "bg-spirit/20 text-warn" : "bg-sunk text-ink-3"}`}>{g.rows.length}</span>
              </summary>
              <p className="text-[13px] text-ink-3">{g.sub}</p>
              <ul className="mt-1 divide-y divide-line">
                {g.rows.map(({ group, ...r }) => (
                  <ItemMatch key={`${group}${r.id}`} {...r} products={products} />
                ))}
              </ul>
            </details>
          ))}
      </section>
    </KeepForm>
  );

  const reread = (
    <RunButton action={readSquareAction} busy="Reading Square…" className="btn-ghost">
      Read items again
    </RunButton>
  );
  return live ? (
    <details className="group mt-8" open={groups[0].rows.length > 0}>
      <summary className="btn-secondary list-none [&::-webkit-details-marker]:hidden">Items and locations</summary>
      <div className="mt-3 flex justify-end">{reread}</div>
      {form}
    </details>
  ) : (
    <section aria-labelledby="setup-h" className="mt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-[60ch]">
          <h2 id="setup-h" className="font-serif text-[24px] leading-tight font-semibold tracking-[-0.02em]">
            Check this once, then it runs by itself
          </h2>
          <p className="mt-1.5 text-sm text-ink-2">Proofline read {items.length} item{items.length === 1 ? "" : "s"} from Square and matched what it could. Nothing is counted until you confirm.</p>
        </div>
        {reread}
      </div>
      {form}
    </section>
  );
}

function Mode({ value, checked, title, text }: { value: string; checked: boolean; title: string; text: string }) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl bg-sunk/60 p-4 ring-1 ring-line transition-shadow has-checked:bg-card has-checked:ring-2 has-checked:ring-accent has-focus-visible:outline-2 has-focus-visible:outline-accent">
      <input type="radio" name="mode" value={value} defaultChecked={checked} className="mt-0.5 size-5 shrink-0 accent-[var(--color-accent)]" />
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="mt-1 block text-[13px] leading-relaxed text-ink-2">{text}</span>
      </span>
    </label>
  );
}
