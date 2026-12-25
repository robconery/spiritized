import Link from "next/link";
import { Chip, type Tone, connectionState } from "@/components/app/connect-ui";
import { PageHead, time } from "@/components/app/fields";
import { wire } from "@/wiring";
import { booksRows } from "../../lib/books";
import { requirePermission } from "../../lib/company";

export const metadata = { title: "Connections" };

export default async function Connections() {
  const m = await requirePermission("approve");
  const app = wire();
  const [square, books] = await Promise.all([app.connectionLookup.forOrg(m.org.id, "square"), app.connectionLookup.forOrg(m.org.id, "quickbooks")]);
  const [squareSetup, booksSetup] = await Promise.all([square ? app.squareSetup.setup(m.org.id, square.externalId) : null, books ? app.booksSetup.setup(m.org.id, books.externalId) : null]);
  const env = app.connectionEnv;
  const s = connectionState(env.square !== null, square, env.square, Boolean(squareSetup?.confirmedAt));
  const b = connectionState(env.quickbooks !== null, books, env.quickbooks, Boolean(booksSetup?.mapping));
  const rows = b.tone === "good" && booksSetup ? await booksRows(m, booksSetup) : [];
  const failed = rows.filter((r) => r.state === "failed").length;

  return (
    <div>
      <PageHead title="Connections" sub="Your till and your accounting, kept in step with the ledger." />
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <Card href="/app/connections/square" title="Square" kicker="Tasting room" state={s} text="Bottles and pours sold on Square come off your tasting-room stock within minutes." foot={s.tone === "good" && squareSetup?.pulledTo ? `Last checked ${time(squareSetup.pulledTo)}` : null} />
        <Card
          href="/app/connections/quickbooks"
          title="QuickBooks"
          kicker="Accounting"
          state={failed ? { tone: "bad", label: `${failed} need${failed === 1 ? "s" : ""} you` } : b}
          text="Invoices, supplier bills, cost of goods and excise go to your books once, without retyping."
          foot={b.tone === "good" ? `${rows.filter((r) => r.state === "synced").length} in QuickBooks, ${rows.filter((r) => r.state === "waiting").length} waiting` : null}
        />
      </div>
      <p className="mt-6 text-sm text-ink-2">
        Bottles in the tasting room are counted on{" "}
        <Link href="/app/connections/square/shelf" className="font-medium text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent">
          the tasting room page
        </Link>
        , with or without Square.
      </p>
    </div>
  );
}

function Card({ href, title, kicker, text, state, foot }: { href: string; title: string; kicker: string; text: string; state: { tone: Tone; label: string }; foot: string | null }) {
  return (
    <Link href={href} className="card-link group flex flex-col p-5 sm:p-6">
      <span className="flex items-start justify-between gap-3">
        <span className="lbl pt-1">{kicker}</span>
        <Chip tone={state.tone}>{state.label}</Chip>
      </span>
      <span className="mt-2 font-serif text-[26px] leading-tight font-semibold tracking-[-0.02em]">{title}</span>
      <span className="mt-2 max-w-[42ch] text-sm leading-relaxed text-ink-2">{text}</span>
      <span className="mt-auto flex items-center justify-between gap-3 pt-5 text-[13px] text-ink-3">
        <span className="num">{foot}</span>
        <span className="font-medium text-accent">Open</span>
      </span>
    </Link>
  );
}
