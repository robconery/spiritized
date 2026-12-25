import type { Metadata } from "next";
import { DocPage, PROSE } from "@/components/site/doc-page";
import { CONTACT_EMAIL } from "@/components/site/site-footer";
import { wire } from "@/wiring";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What we collect, who handles it, and what you can do with your data.",
};

export default function PrivacyPage() {
  const { appName } = wire();
  return (
    <DocPage eyebrow="Draft, last updated December 2026" title="Privacy policy" intro={`How ${appName} handles your distillery's data, in plain words.`}>
      <div className={`max-w-[68ch] ${PROSE}`}>
        <h2>Your data is yours</h2>
        <p>
          The records you put into {appName} belong to you: production, barrels, stock, sales, invoices, reports and everything else. We hold them to
          run the service for you and for no other purpose.
        </p>

        <h2>What we collect</h2>
        <ul>
          <li>Your name and email address, to sign you in and contact you about your account.</li>
          <li>The records you and your team enter or import.</li>
          <li>Basic logs (time, page, errors) to keep the service running and find faults.</li>
        </ul>

        <h2>What we never do</h2>
        <ul>
          <li>We never use your data to train AI models, ours or anyone else&apos;s.</li>
          <li>We never sell your data or share it for advertising.</li>
          <li>We never file, pay or send anything to TTB, Pay.gov or anyone else on your behalf.</li>
        </ul>

        <h2>Who handles it</h2>
        <ul>
          <li>
            <strong>Cloudflare</strong> hosts the app and stores your data.
          </li>
          <li>
            <strong>Stripe</strong> handles payments. Your card details go to Stripe and never reach us.
          </li>
          <li>
            <strong>Resend</strong> sends our email, such as your sign-in codes.
          </li>
          <li>
            <strong>Google</strong>, only if you choose to sign in with Google.
          </li>
          <li>
            <strong>Square</strong> and <strong>Intuit</strong> (QuickBooks), only if you connect them. {appName} reads your sales from Square and sends
            invoices, bills and month-end entries to QuickBooks.
          </li>
          <li>
            <strong>Anthropic</strong> or <strong>OpenAI</strong>, only if you connect Claude or ChatGPT. They see what your assistant looks up.
          </li>
        </ul>

        <h2>On your phone</h2>
        <p>
          The floor page keeps a copy of itself, half-typed forms and unsent entries on the phone, so it works with no signal. Signing out removes the page
          and the half-typed forms. Entries you haven&apos;t sent yet stay until you send or discard them.
        </p>

        <h2>Export and retention</h2>
        <p>You can export all of your data at any time.</p>
        <p>
          If you cancel, you keep read access for 12 months, and can export during that time. After that we delete your distillery&apos;s records,
          except what we must keep by law, such as billing records.
        </p>

        <h2>Questions</h2>
        <p>
          Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>.
        </p>
      </div>
    </DocPage>
  );
}
