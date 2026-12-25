import Link from "next/link";
import { cookies } from "next/headers";
import { ActionForm, Submit } from "@/components/app/action-form";
import { RunButton } from "@/components/app/connect-client";
import { ConnectCard, ConnectionFoot, NotSwitchedOn, Notice } from "@/components/app/connect-ui";
import { Empty, Field, PageHead, day, dayYear } from "@/components/app/fields";
import { money } from "@/core/plant/model";
import { ACCOUNT_KEYS, KEYS, choicesFor, proposeMapping } from "@/core/quickbooks/model/accounts";
import type { Row, RowState } from "@/core/quickbooks/model/sync";
import type { BooksSetup } from "@/core/quickbooks/queries";
import { wire } from "@/wiring";
import { booksRows } from "../../../lib/books";
import { type MemberContext, requirePermission } from "../../../lib/company";
import { NOTICE_COOKIE } from "../../../lib/connect";
import { confirmMappingAction, readChartAction, retryEntryAction, syncBooksAction } from "../actions";

export const metadata = { title: "QuickBooks" };

export default async function QuickBooks() {
  const m = await requirePermission("approve");
  const app = wire();
  const env = app.connectionEnv.quickbooks;
  const c = env ? await app.connectionLookup.forOrg(m.org.id, "quickbooks") : null;
  const connected = c && c.env === env;
  const setup = connected ? await app.booksSetup.setup(m.org.id, c.externalId) : null;
  const live = Boolean(connected && !c.broken && setup?.mapping);
  const rows = live && setup ? await booksRows(m, setup) : [];
  const count = (s: RowState) => rows.filter((r) => r.state === s).length;
  const ready = rows.some((r) => r.state === "waiting" && (r.note.startsWith("Goes across") || r.note.startsWith("Voided here") || r.note.startsWith("Changed here")));
  const notice = (await cookies()).get(NOTICE_COOKIE)?.value;

  return (
    <div>
      <Link href="/app/connections" className="inline-flex min-h-11 items-center text-sm text-ink-3 hover:text-accent">
        Connections
      </Link>
      <PageHead title="QuickBooks" sub={live ? `${count("synced")} in QuickBooks, ${count("waiting")} waiting${count("failed") ? `, ${count("failed")} to fix` : ""}.` : "Invoices, bills, cost of goods and excise, sent to your books once."}>
        {live && (
          <RunButton action={syncBooksAction} busy="Syncing…" auto={ready}>
            Sync now
          </RunButton>
        )}
      </PageHead>
      {notice && <Notice tone="bad">{notice}</Notice>}

      {!env ? (
        <NotSwitchedOn name="QuickBooks" meanwhile="Until then, invoices and receipts are all in Proofline, ready to go across on the day you connect." />
      ) : !connected || c.broken ? (
        <>
          {connected && c.broken && (
            <Notice tone="bad" title="QuickBooks is disconnected">
              {c.broken} Nothing is lost: what&apos;s waiting goes across once it&apos;s back.
            </Notice>
          )}
          <ConnectCard
            provider="quickbooks"
            name="QuickBooks"
            title={connected ? "Pick up where it stopped" : "Stop typing things twice"}
            points={["Issued invoices, approved supplier bills, the month's cost of goods and its excise go to QuickBooks by themselves.", "The back office picks the accounts once. Nothing is sent before that.", "Proofline never pays a bill, files a tax return or touches entries it didn't make."]}
            canSetup={m.can("setup")}
            again={Boolean(connected)}
          />
        </>
      ) : !setup ? (
        <section className="card mt-6 max-w-2xl p-6">
          <h2 className="font-serif text-xl font-semibold">QuickBooks is connected</h2>
          <p className="mt-2 mb-4 text-sm text-ink-2">Its chart of accounts hasn&apos;t been read yet.</p>
          <RunButton action={readChartAction} busy="Reading accounts…" className="btn-primary" auto>
            Read the accounts
          </RunButton>
        </section>
      ) : (
        <>
          {live && <Status rows={rows} startsOn={setup.startsOn as string} />}
          <Mapping m={m} setup={setup} live={live} />
        </>
      )}
      {connected && !c.broken && (
        <ConnectionFoot
          provider="quickbooks"
          name="QuickBooks"
          c={c}
          canSetup={m.can("setup")}
          account="QuickBooks company"
          note={c.refreshExpiresAt ? `The connection renews itself. Left unused, it ends on ${dayYear(c.refreshExpiresAt)}.` : undefined}
        />
      )}
    </div>
  );
}

const KIND: Record<Row["kind"], string> = { invoice: "Invoice", bill: "Supplier bill", cogs: "Journal entry", excise: "Journal entry" };

function Status({ rows, startsOn }: { rows: Row[]; startsOn: string }) {
  const failed = rows.filter((r) => r.state === "failed");
  const waiting = rows.filter((r) => r.state === "waiting");
  const synced = rows.filter((r) => r.state === "synced");
  if (!rows.length)
    return (
      <div className="card mt-6 p-5 sm:p-6">
        <Empty title="Nothing to send yet">Invoices you issue and receipts you approve, dated {day(`${startsOn}T22:00:00Z`)} or later, show up here with where they stand.</Empty>
      </div>
    );
  return (
    <div className="mt-6 space-y-6">
      {failed.length > 0 && (
        <section aria-labelledby="failed-h" className="card overflow-hidden shadow-[0_0_0_1.5px_rgba(174,50,30,0.35),0_4px_14px_-4px_rgba(174,50,30,0.18)]">
          <h2 id="failed-h" className="px-5 pt-5 pb-3 font-serif text-lg font-semibold sm:px-6">
            {failed.length === 1 ? "One entry needs you" : `${failed.length} entries need you`}
          </h2>
          <ul>
            {failed.map((r) => (
              <li key={`${r.kind}${r.localId}`} className="border-t border-line px-5 py-4 sm:px-6">
                <Head r={r} />
                <p className="mt-2 text-sm font-medium text-bad">{r.note}</p>
                {r.fix && <p className="mt-1 max-w-[70ch] text-sm text-ink-2">{r.fix}</p>}
                {r.canRetry && <Retry r={r} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {waiting.length > 0 && (
        <section aria-labelledby="waiting-h" className="card overflow-hidden">
          <h2 id="waiting-h" className="px-5 pt-5 pb-3 font-serif text-lg font-semibold sm:px-6">
            Waiting
          </h2>
          <ul>
            {waiting.map((r) => (
              <li key={`${r.kind}${r.localId}`} className="border-t border-line px-5 py-3.5 sm:px-6">
                <Head r={r} />
                <p className="mt-1 max-w-[70ch] text-[13px] text-ink-3">{r.note}</p>
                {r.canRetry && <Retry r={r} />}
              </li>
            ))}
          </ul>
        </section>
      )}
      {synced.length > 0 && (
        <details className="group card overflow-hidden" open={!failed.length && !waiting.length}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 px-5 sm:px-6 [&::-webkit-details-marker]:hidden">
            <svg aria-hidden viewBox="0 0 24 24" className="size-4 text-ink-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M9 6l6 6-6 6" />
            </svg>
            <span className="font-serif text-lg font-semibold">In QuickBooks</span>
            <span className="num text-sm text-ink-3">{synced.length}</span>
          </summary>
          <ul>
            {synced.map((r) => (
              <li key={`${r.kind}${r.localId}`} className="border-t border-line px-5 py-3 sm:px-6">
                <Head r={r} />
                {r.note !== "In QuickBooks." && <p className="mt-1 text-[13px] text-ink-3">{r.note}</p>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Head({ r }: { r: Row }) {
  return (
    <div className="flex items-baseline justify-between gap-4 text-sm">
      <span className="min-w-0">
        <b className="font-semibold">{r.title}</b>
        <span className="block text-[13px] text-ink-3">
          {KIND[r.kind]} · {r.who} · <span className="num">{day(`${r.on}T22:00:00Z`)}</span>
        </span>
      </span>
      <span className="num shrink-0 font-medium">{r.cents ? money(r.cents) : ""}</span>
    </div>
  );
}

function Retry({ r }: { r: Row }) {
  return (
    <ActionForm action={retryEntryAction} keep className="mt-3">
      <input type="hidden" name="kind" value={r.kind} />
      <input type="hidden" name="localId" value={r.localId} />
      <Submit className="btn-secondary" pendingText="Trying…">
        Try again
      </Submit>
    </ActionForm>
  );
}

/** The accounts each kind of entry goes to. Confirmed once by the back office. */
function Mapping({ m, setup, live }: { m: MemberContext; setup: BooksSetup; live: boolean }) {
  const guess = proposeMapping(setup.chart);
  const missing = KEYS.filter((k) => !choicesFor(k, setup.chart).length || (!setup.mapping && !guess[k]));
  const today = wire().now().toISOString().slice(0, 10);
  const reread = (
    <RunButton action={readChartAction} busy="Reading accounts…" className="btn-ghost">
      Read accounts again
    </RunButton>
  );
  const form = (
    <ActionForm action={confirmMappingAction} keep className="card mt-5 p-5 sm:p-6">
      <div className="divide-y divide-line">
        {KEYS.map((k) => {
          const a = ACCOUNT_KEYS[k];
          const choices = choicesFor(k, setup.chart);
          return (
            <div key={k} className="grid gap-x-6 gap-y-2 py-3.5 first:pt-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,320px)] sm:items-center">
              <label htmlFor={`acc-${k}`} className="min-w-0">
                <span className="block text-sm font-semibold">{a.label}</span>
                <span className="block text-[13px] text-ink-3">{choices.length ? a.use : `Add ${a.create} in QuickBooks, then read the accounts again.`}</span>
              </label>
              <select id={`acc-${k}`} name={k} defaultValue={setup.mapping?.[k] ?? guess[k] ?? ""} className={`field ${(setup.mapping?.[k] ?? guess[k]) ? "" : "border-spirit-2/60 bg-spirit/10"}`}>
                <option value="">{choices.length ? "Pick an account" : "No account of this type"}</option>
                {choices.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
            </div>
          );
        })}
      </div>
      <div className="mt-3 grid gap-4 border-t border-line pt-5 sm:grid-cols-[minmax(0,240px)_1fr] sm:items-start">
        <Field label="Send entries dated from">
          <input name="startsOn" type="date" required defaultValue={setup.startsOn ?? `${today.slice(0, 7)}-01`} className="field num" />
        </Field>
        <p className="text-[13px] leading-relaxed text-ink-3 sm:pt-7">Pick the first day you haven&apos;t typed into QuickBooks yourself. Anything older stays out, so nothing shows up twice.</p>
      </div>
      <Submit className="btn-primary mt-6 w-full sm:w-auto" pendingText="Saving…">
        {live ? "Save changes" : "Confirm and start syncing"}
      </Submit>
      {live && <p className="mt-3 text-[13px] text-ink-3">New accounts apply to entries sent from now on.</p>}
    </ActionForm>
  );
  const numbers = !setup.customNumbers && (
    <Notice tone="idle" title="QuickBooks picks its own invoice numbers for now">
      To keep Proofline&apos;s numbers, turn on Custom transaction numbers in QuickBooks (Account and settings, Sales), then read the accounts again. Until then the Proofline number is in each invoice&apos;s private note.
    </Notice>
  );
  if (live)
    return (
      <>
        {numbers}
        <details className="mt-8">
          <summary className="btn-secondary list-none [&::-webkit-details-marker]:hidden">Accounts</summary>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13px] text-ink-3">
              Confirmed by {setup.confirmedBy} {setup.confirmedAt && `on ${dayYear(setup.confirmedAt)}`}.
            </p>
            {reread}
          </div>
          {form}
        </details>
      </>
    );
  return (
    <section aria-labelledby="map-h" className="mt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-[60ch]">
          <h2 id="map-h" className="font-serif text-[24px] leading-tight font-semibold tracking-[-0.02em]">
            Check the accounts once
          </h2>
          <p className="mt-1.5 text-sm text-ink-2">
            {missing.length ? `Proofline found most of them in ${m.org.name}'s chart. ${missing.length} still need${missing.length === 1 ? "s" : ""} you.` : `Proofline found them all in ${m.org.name}'s chart. Nothing is sent until you confirm.`}
          </p>
        </div>
        {reread}
      </div>
      {form}
      {numbers}
    </section>
  );
}
