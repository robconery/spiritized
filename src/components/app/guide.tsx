"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { StageArt } from "./stage-art";

/**
 * Help that is always in reach, and the first-run walkthrough (D-035).
 * A Help button floats in the corner of every app page; it opens a small panel with the
 * walkthrough, the help guide, the Connect AI page and an email address. The walkthrough
 * opens by itself the first time someone reaches the app, and again from the panel or /app?tour=1.
 */
export function Guide({
  firstName,
  company,
  sample,
  connected,
  autoOpen,
  email,
  appName,
  finish,
}: {
  firstName: string | null;
  company: string;
  sample: boolean;
  connected: boolean;
  autoOpen: boolean;
  email: string;
  appName: string;
  finish: () => Promise<void>;
}) {
  const path = usePathname();
  const askedFor = useSyncExternalStore(noop, tourInUrl, () => false);
  const [tour, setTour] = useState<"auto" | "open" | "closed">("auto");
  const touring = tour === "open" || (tour === "auto" && (autoOpen || askedFor));
  const [panel, setPanel] = useState(false);
  const finished = useRef(!autoOpen);

  const done = useCallback(() => {
    setTour("closed");
    if (tourInUrl()) window.history.replaceState(null, "", window.location.pathname);
    if (!finished.current) {
      finished.current = true;
      void finish();
    }
  }, [finish]);

  // Ask has its own question bar at the foot of the screen; Help stays in the header there.
  const floating = path !== "/app/ask";

  return (
    <>
      {floating && (
        <div className="fixed right-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-30 lg:right-6 lg:bottom-6 print:hidden">
          {panel && <HelpPanel connected={connected} email={email} onTour={() => (setPanel(false), setTour("open"))} onClose={() => setPanel(false)} />}
          <button
            type="button"
            onClick={() => setPanel((p) => !p)}
            aria-expanded={panel}
            aria-controls="help-panel"
            className="ml-auto flex min-h-12 items-center gap-2 rounded-full bg-char pr-2 pl-2 text-sm font-semibold text-paper shadow-lift transition-transform hover:-translate-y-0.5 active:scale-95 lg:pr-4"
          >
            <span aria-hidden className="grid size-8 place-items-center rounded-full bg-spirit font-serif text-base text-ink">
              ?
            </span>
            <span className="sr-only lg:not-sr-only">Help</span>
          </button>
        </div>
      )}
      {touring && <Tour firstName={firstName} company={company} sample={sample} connected={connected} appName={appName} onDone={done} />}
    </>
  );
}

const noop = () => () => {};
/** /app?tour=1 (from the help guide) opens the walkthrough. */
const tourInUrl = () => new URLSearchParams(window.location.search).get("tour") === "1";

function HelpPanel({ connected, email, onTour, onClose }: { connected: boolean; email: string; onTour: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button, a")?.focus();
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    // A tap anywhere outside the panel and its button closes it.
    const away = (e: PointerEvent) => !(e.target as Element | null)?.closest("#help-panel, [aria-controls='help-panel']") && onClose();
    window.addEventListener("keydown", key);
    window.addEventListener("pointerdown", away);
    return () => (window.removeEventListener("keydown", key), window.removeEventListener("pointerdown", away));
  }, [onClose]);
  const row = "flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-ink hover:bg-sunk";
  return (
    <div id="help-panel" ref={ref} role="dialog" aria-label="Help" className="rise mb-3 w-[min(20rem,calc(100vw-2rem))] rounded-[18px] bg-card p-2 shadow-lift">
      <p className="px-3 pt-2 font-serif text-lg font-semibold">Need a hand?</p>
      <p className="px-3 pb-2 text-xs text-ink-3">Help lives in this corner on every page.</p>
      <button type="button" onClick={onTour} className={row}>
        <Dot>▶</Dot>
        Take the tour again
      </button>
      <Link href="/help" onClick={onClose} className={row}>
        <Dot>?</Dot>
        Read the help guide
      </Link>
      {!connected && (
        <Link href="/app/connect" onClick={onClose} className={row}>
          <Dot tone="spirit">+</Dot>
          Hook up your AI
        </Link>
      )}
      <a href={`mailto:${email}`} className={row}>
        <Dot>@</Dot>
        <span className="min-w-0">
          Email a real person
          <span className="block truncate text-xs font-normal text-ink-3">{email}</span>
        </span>
      </a>
    </div>
  );
}

function Dot({ children, tone = "char" }: { children: React.ReactNode; tone?: "char" | "spirit" }) {
  return (
    <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${tone === "spirit" ? "bg-spirit text-ink" : "bg-sunk-2 text-ink-2"}`}>
      {children}
    </span>
  );
}

type Step = { title: string; body: React.ReactNode; art: React.ReactNode; dark?: boolean };

/** The walkthrough: six short cards, a proof gauge that fills as you go, skippable at any point. */
function Tour({ firstName, company, sample, connected, appName, onDone }: { firstName: string | null; company: string; sample: boolean; connected: boolean; appName: string; onDone: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [n, setN] = useState(0);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal();
    return () => d?.close();
  }, []);

  const steps: Step[] = [
    {
      title: firstName ? `Aloha, ${firstName}. Welcome to ${appName}.` : `Aloha. Welcome to ${appName}.`,
      body: (
        <>
          <p>
            {appName} keeps {possessive(company)} books: every mash, still run, barrel and bottle. From those records it writes your monthly TTB reports and excise
            return, ready for you to check.
          </p>
          {sample ? <p>You&apos;re in the sample distillery right now. Everything here is made up, so poke at anything you like.</p> : <p>This tour takes about a minute.</p>}
        </>
      ),
      art: <StageArt art="still" size={176} priority className="h-40 w-auto" fluid />,
    },
    {
      title: "How a month works",
      body: (
        <p>
          Your team logs work as it happens. {appName} keeps every entry in a ledger that never forgets. At the end of the month its helpers, we call them
          agents, draft your reports. Nothing goes anywhere until a person approves it.
        </p>
      ),
      art: (
        <div className="flex items-end gap-1 sm:gap-2">
          {(["fermenter", "still", "barrel"] as const).map((a, i) => (
            <div key={a} className="flex items-end gap-1 sm:gap-2">
              <StageArt art={a} size={88} className="h-20 w-auto sm:h-24" fluid />
              {i < 2 && <span aria-hidden className="mb-10 h-px w-4 bg-spirit sm:w-6" />}
            </div>
          ))}
          <span aria-hidden className="mb-10 h-px w-4 bg-spirit sm:w-6" />
          <span className="stamp stamp-land mb-8 border-good text-good">Approved</span>
        </div>
      ),
    },
    {
      title: "The floor, from your phone",
      body: (
        <p>
          Open <b>Floor</b> and tap a tank or barrel to see what&apos;s in it. Log a reading, a transfer or a fill by typing it or saying it out loud. Every entry
          carries the name of whoever made it.
        </p>
      ),
      art: (
        <div className="flex items-center gap-2">
          <StageArt art="fermenter" size={160} className="h-36 w-auto sm:h-40" fluid />
          <p className="rise max-w-[10.5rem] rounded-[16px] rounded-bl-sm bg-char px-3 py-2 text-xs leading-snug text-paper shadow-lift [animation-delay:200ms]">
            “FV‑2, gravity 1.010, 82 degrees”
          </p>
        </div>
      ),
    },
    {
      title: "Your inbox is the to-do list",
      body: (
        <p>
          When an agent drafts something, a monthly report, an invoice or a fix, it lands in <b>Inbox</b>. Read it, change it if you like, then approve or
          reject. You file with TTB yourself, in Pay.gov. {appName} never files, pays or sends anything on its own.
        </p>
      ),
      art: (
        <div className="relative w-64 rounded-[14px] bg-card p-4 text-left shadow-lift">
          <p className="lbl">Draft · waiting for you</p>
          <p className="mt-1 font-serif text-base font-semibold">Monthly report of production</p>
          <div className="mt-3 space-y-1.5">
            <span className="block h-1.5 w-full rounded-full bg-sunk-2" />
            <span className="block h-1.5 w-4/5 rounded-full bg-sunk-2" />
            <span className="block h-1.5 w-3/5 rounded-full bg-sunk-2" />
          </div>
          <span className="stamp stamp-land absolute -right-3 -bottom-3 border-accent bg-card text-accent [animation-delay:250ms]">Approved</span>
        </div>
      ),
    },
    {
      title: connected ? "Your AI is hooked up" : "Now the big one: hook up your AI",
      dark: true,
      body: connected ? (
        <p>
          {appName} is made to be run by talking to your AI, and yours is connected. Ask it what&apos;s in a tank, tell it a reading, or have it check whether the
          month is ready to close.
        </p>
      ) : (
        <>
          <p>
            {appName} is made to be run by talking to an AI assistant like Claude or ChatGPT. Hook yours up with the {appName} connector and you can ask it
            what&apos;s in a tank, tell it a reading, or have it check whether the month is ready to close.
          </p>
          <p className="font-semibold text-ink">Until your AI is connected, {appName} won&apos;t work the way it&apos;s meant to. It takes about five minutes.</p>
        </>
      ),
      art: (
        <div className="w-72 space-y-2 text-left text-[13px]">
          <p className="ml-auto w-fit rounded-[16px] rounded-br-sm bg-paper px-3 py-2 text-ink">What&apos;s still blocking the month?</p>
          <p className="rise w-fit max-w-[16rem] rounded-[16px] rounded-bl-sm bg-white/10 px-3 py-2 text-paper [animation-delay:300ms]">
            Two drafts are waiting for you, and FV‑3 needs a closing gauge. Want me to open them?
          </p>
        </div>
      ),
    },
    {
      title: "Help is always one tap away",
      body: (
        <p>
          Stuck, curious, or something looks wrong? Tap <b>Help</b>, the round <b>?</b> in the corner of every page, or the one at the top. You&apos;ll find a
          plain-English guide, this tour again, and a real person at the end of an email.
        </p>
      ),
      art: (
        <span aria-hidden className="relative grid size-28 place-items-center rounded-full bg-spirit font-serif text-6xl font-semibold text-ink shadow-lift">
          ?
          <span className="absolute inset-0 animate-ping rounded-full bg-spirit/40 [animation-duration:2.2s]" />
        </span>
      ),
    },
  ];

  const s = steps[n];
  const last = n === steps.length - 1;
  const aiStep = n === 4 && !connected;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="tour-title"
      onCancel={(e) => (e.preventDefault(), onDone())}
      className="m-auto w-[min(34rem,calc(100vw-1.5rem))] overflow-hidden rounded-[22px] bg-card p-0 text-ink shadow-lift backdrop:bg-char/55 backdrop:backdrop-blur-sm"
    >
      <div key={n} className={`rise grid h-56 place-items-center overflow-hidden px-6 ${s.dark ? "bg-char" : "bg-paper"}`}>
        {s.art}
      </div>
      <div className="px-6 pt-5 pb-6 sm:px-8">
        <div className="flex items-center gap-3">
          <div aria-hidden className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-sunk-2">
            <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-spirit-2 to-spirit transition-[width] duration-500 ease-out" style={{ width: `${((n + 1) / steps.length) * 100}%` }} />
          </div>
          <span className="num text-xs text-ink-3">
            {n + 1} of {steps.length}
          </span>
        </div>
        <h2 id="tour-title" className="mt-4 font-serif text-[26px] leading-tight font-semibold tracking-[-0.02em]">
          {s.title}
        </h2>
        <div className="mt-2.5 space-y-2.5 text-[15px] leading-relaxed text-ink-2 [&_b]:font-semibold [&_b]:text-ink">{s.body}</div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {!last && (
            <button type="button" onClick={onDone} className="btn-ghost min-h-11 px-3 text-sm text-ink-3">
              Skip the tour
            </button>
          )}
          <span className="flex-1" />
          {n > 0 && (
            <button type="button" onClick={() => setN(n - 1)} className="btn-secondary min-h-11">
              Back
            </button>
          )}
          {aiStep ? (
            <>
              <button type="button" onClick={() => setN(n + 1)} className="btn-secondary min-h-11">
                Later
              </button>
              <Link href="/app/connect" onClick={onDone} className="btn-primary min-h-11">
                Hook up my AI
              </Link>
            </>
          ) : last ? (
            <button type="button" onClick={onDone} className="btn-primary min-h-11" autoFocus>
              Let&apos;s go
            </button>
          ) : (
            <button type="button" onClick={() => setN(n + 1)} className="btn-primary min-h-11" autoFocus>
              {n === 0 ? "Show me around" : "Next"}
            </button>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** On every app page until AI is hooked up (D-035), except Connect AI itself, which says it bigger. */
export function AiBanner({ appName }: { appName: string }) {
  const path = usePathname();
  if (path.startsWith("/app/connect")) return null;
  return (
    <div role="note" className="mb-6 flex flex-col gap-3 rounded-[14px] border border-spirit/40 bg-spirit/12 p-4 sm:flex-row sm:items-center print:hidden">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-spirit text-ink">
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 7V3M15 7V3M7 7h10v4a5 5 0 0 1-10 0zM12 16v5" />
        </svg>
      </span>
      <p className="min-w-0 flex-1 text-sm leading-relaxed text-ink-2">
        <b className="font-semibold text-ink">{appName} won&apos;t work the way it&apos;s meant to until you hook up your AI.</b> Connect Claude, ChatGPT or another
        assistant with the {appName} connector. It takes about five minutes.
      </p>
      <Link href="/app/connect" className="btn-primary min-h-11 shrink-0">
        Hook up my AI
      </Link>
    </div>
  );
}

/** "Kiawe Hollow's", or "Kiawe Hollow Distillers'" for a name ending in s. */
const possessive = (name: string) => (/s$/i.test(name.trim()) ? `${name.trim()}’` : `${name.trim()}’s`);
