import type { Metadata } from "next";
import Link from "next/link";
import { DocPage, PROSE } from "@/components/site/doc-page";
import { CONTACT_EMAIL } from "@/components/site/site-footer";
import { MAPPING } from "@/core/reports/model";
import { wire } from "@/wiring";

export const metadata: Metadata = {
  title: "About",
  description: "Who builds the back office for US craft distilleries, why, and what we promise.",
};

const PROMISES = [
  { title: "Export any time", body: "Every entry, barrel, draft and report, in plain files, whenever you ask." },
  { title: "Twelve months of read access", body: "If you cancel, you can still sign in and read everything for 12 months, and export it again." },
  { title: "Agents never file, pay or send", body: "They write drafts. Nothing reaches TTB, Pay.gov, your bank or your customers from an agent." },
  { title: "A person approves everything", body: "Every draft waits for someone on your team to approve, edit or reject it. Nothing posts until then." },
  {
    title: "You know what an expert has checked",
    body: MAPPING.reviewedBy
      ? `${MAPPING.reviewedBy} reviewed how entries map to each report line.`
      : "How entries map to each report line still has to be reviewed by a distilled spirits compliance expert. Every report says so until that is done.",
  },
] as const;

export default function AboutPage() {
  const { appName } = wire();
  return (
    <DocPage
      eyebrow="About"
      title={`${appName} is built for the distillery owner who signs the TTB reports`}
      intro="One person builds it, with one working distillery checking every step."
    >
      <div className="grid gap-14 lg:grid-cols-[1fr_380px] lg:gap-20">
        <div className={`max-w-[68ch] ${PROSE}`}>
          <h2>Who builds it</h2>
          <p>
            I&apos;m Rob. I build {appName} on my own. A craft distillery in Hawaii is the first design partner. They check each step against how they
            close a month today, and their requests shape what I build next. Founding distilleries join that loop.
          </p>

          <h2>Why</h2>
          <p>
            On the 15th of every month a craft distillery turns its still runs, barrels, bottling and sales into TTB reports. Production, storage and
            processing each get their own report, and the numbers have to agree across all three plus the excise return.
          </p>
          <p>
            The data usually lives in a spreadsheet of barrels, a production log, the POS and QuickBooks. The software that ties it together either
            skips the financials or costs $20,000 to $50,000 a year and months to set up. So the owner spends days compiling, and signs a federal
            report they can&apos;t fully trace.
          </p>
          <p>
            {appName} keeps one record of everything that happened. Agents draft the month&apos;s work from it. The owner approves each draft, and
            every number on a report opens the entries behind it.
          </p>

          <h2>Talk to me</h2>
          <p>
            Questions, a demo of your own month, or a report you want reproduced: write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
          </p>
          <p>
            Ready to start? <Link href="/sign-in">Sign in</Link> and the sample distillery is waiting, or read the <Link href="/help">help centre</Link>{" "}
            first.
          </p>
        </div>

        <aside aria-labelledby="promises-h" className="lg:pt-1">
          <h2 id="promises-h" className="font-serif text-[26px] leading-tight font-medium tracking-tight text-ink">
            What we promise
          </h2>
          <ul className="mt-6 divide-y divide-line overflow-hidden rounded-[14px] bg-card shadow-lift">
            {PROMISES.map((p) => (
              <li key={p.title} className="p-5">
                <h3 className="font-semibold text-ink">{p.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-ink-2">{p.body}</p>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </DocPage>
  );
}
