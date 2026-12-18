import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

/** Text styles for long-form pages (about, help, privacy, terms), set once here. */
export const PROSE = [
  "text-[16px] leading-[1.7] text-ink-2",
  "[&_h2]:mt-14 [&_h2]:scroll-mt-24 [&_h2]:font-serif [&_h2]:text-[28px] [&_h2]:leading-tight [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-ink [&_h2:first-child]:mt-0",
  "[&_h3]:mt-8 [&_h3]:font-semibold [&_h3]:text-ink",
  "[&_p]:mt-4 [&_ul]:mt-4 [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:list-disc [&_ul]:marker:text-ink-4 [&_ol]:mt-4 [&_ol]:space-y-2 [&_ol]:pl-5 [&_ol]:list-decimal [&_ol]:marker:text-ink-3",
  "[&_strong]:font-semibold [&_strong]:text-ink",
  "[&_code]:num [&_code]:rounded [&_code]:bg-sunk [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:text-[14px] [&_code]:text-ink",
  "[&_a]:text-accent-2 [&_a]:underline [&_a]:decoration-accent/30 [&_a]:underline-offset-4 [&_a]:transition-colors hover:[&_a]:decoration-accent",
].join(" ");

/** The shell for a long-form public page: header, a title band, the body, the footer. */
export function DocPage({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <SiteHeader tone="dark" />
      <main id="main">
        <div className="relative isolate overflow-hidden bg-char text-paper" data-section={eyebrow}>
          <div aria-hidden className="hero-glow pointer-events-none absolute inset-0 -z-10" />
          <div className="mx-auto max-w-6xl px-5 pt-16 pb-16 sm:px-8 sm:pt-24 sm:pb-20" data-enter>
            <h1 className="max-w-3xl font-serif text-[38px] leading-[1.06] font-semibold tracking-[-0.03em] text-paper sm:text-[56px]">{title}</h1>
            {intro ? <div className="mt-6 max-w-2xl text-lg leading-relaxed text-paper/70 [&_a]:text-spirit [&_a]:underline [&_a]:decoration-spirit/40 [&_a]:underline-offset-4">{intro}</div> : null}
          </div>
        </div>
        <div className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20">{children}</div>
      </main>
      <SiteFooter />
    </>
  );
}

/** A callout inside long-form text: the one thing a reader must not miss. */
export function Note({ children }: { children: React.ReactNode }) {
  return <div className="mt-6 rounded-[18px] bg-card px-5 py-4 text-[15px] leading-relaxed text-ink shadow-[inset_3px_0_0_var(--color-accent),var(--shadow-lift)]">{children}</div>;
}
