import type { Metadata } from "next";
import { FOUNDING_SEATS } from "@/core/billing/model";
import { DocPage, PROSE } from "@/components/site/doc-page";
import { CONTACT_EMAIL } from "@/components/site/site-footer";
import { wire } from "@/wiring";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms for using the service, in plain words.",
};

export default function TermsPage() {
  const { appName } = wire();
  return (
    <DocPage eyebrow="Draft, last updated December 2026" title="Terms of service" intro={`The agreement between your distillery and ${appName}, in plain words.`}>
      <div className={`max-w-[68ch] ${PROSE}`}>
        <h2>What the service does</h2>
        <p>
          {appName} keeps your distillery&apos;s records and uses agents to draft bookkeeping entries and TTB report drafts from them. Agents write
          drafts only. A person on your team approves each draft before it is recorded.
        </p>

        <h2>You are responsible for what you file</h2>
        <p>
          {appName} does not file with TTB or pay tax for you. Report drafts must be reviewed before you file. You decide what you file in Pay.gov,
          and you are responsible for it, including its accuracy and its timing.
        </p>

        <h2>Your data</h2>
        <ul>
          <li>You own your data. We use it only to run the service for you.</li>
          <li>We never use your data to train AI models.</li>
          <li>You can export all of it at any time.</li>
          <li>If you cancel, you keep read access for 12 months.</li>
        </ul>

        <h2>Accounts</h2>
        <p>
          Keep access to your email account safe; sign-in codes go there. You are responsible for who you invite and the role you give them.
        </p>

        <h2>Payment</h2>
        <p>
          Plans are billed monthly through Stripe. You can cancel any month; cancelling stops the next charge.
        </p>
        <p>
          The founding price is for the first {FOUNDING_SEATS} paying distilleries. Your place is taken when you complete checkout with a card, and the
          price is locked for three years from the start of your subscription. If your trial ends without payment, or your subscription ends, the place
          goes back. A distillery that comes back later pays the price open to new distilleries that day.
        </p>
        <p>
          <strong>The Proof Guarantee.</strong> Send your data and your last filed TTB reports. If we can&apos;t reproduce those reports with every
          difference explained within 14 days of getting complete data, you get every dollar you paid back.
        </p>

        <h2>Changes</h2>
        <p>If these terms change, we tell you by email before the change takes effect.</p>

        <h2>Contact</h2>
        <p>
          Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </div>
    </DocPage>
  );
}
