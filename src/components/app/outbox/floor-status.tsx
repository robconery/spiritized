"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type OutboxState, discard, start, tryAgain } from "@/app/lib/device/outbox";
import { keepFloor, settleOwner } from "@/app/lib/device/pages";
import { ENTRY_TITLES, type OutboxEntry } from "@/core/floor/model/outbox";
import { useOutbox } from "./use-outbox";

const clock = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? time : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })}, ${time}`;
};
const count = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

function line(o: OutboxState, waiting: number, look: number): string {
  if (!o.ready) return "Checking the connection";
  if (o.signedOut) return waiting ? `You're signed out. ${count(waiting)} waiting to send.` : "You're signed out.";
  if (o.online) return waiting ? `Online. Sending ${count(waiting)}.` : look ? `Online. ${look === 1 ? "One entry needs" : `${look} entries need`} a look.` : "Online. Everything is sent.";
  const why = o.serverDown ? "Can't reach the server." : "No connection.";
  return waiting ? `${why} ${count(waiting)} waiting to send.` : `${why} Keep logging, it saves on this phone.`;
}

/** The floor's connection: online or not, what is waiting, when it last sent, and entries that need a look. */
export function FloorStatus({ userId, orgId, renderedAt }: { userId: string; orgId: string; renderedAt: string }) {
  const o = useOutbox();
  const router = useRouter();
  const waiting = o.entries.filter((e) => e.status === "waiting").length;
  const look = o.entries.filter((e) => e.status === "look").reverse();

  useEffect(() => {
    void start({ userId, orgId, renderedAt });
    // A moment later, so a burst of entries keeps one page and not ten.
    const t = setTimeout(() => void settleOwner(userId, orgId).then(() => keepFloor(renderedAt)), 1200);
    return () => clearTimeout(t);
  }, [userId, orgId, renderedAt]);

  const seen = useRef(o.stale);
  useEffect(() => {
    if (o.stale === seen.current) return;
    seen.current = o.stale;
    router.refresh();
  }, [o.stale, router]);

  const calm = o.online && !o.signedOut && !look.length;
  return (
    <>
      <div className="mt-5 flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] bg-white/[0.05] px-4 py-2.5 text-sm ring-1 ring-white/10">
        <p role="status" className="flex min-w-0 items-center gap-2.5 font-medium text-paper">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${!o.ready ? "bg-paper/40" : calm ? "bg-[#8fbf7a]" : "bg-spirit"}`} />
          {line(o, waiting, look.length)}
        </p>
        {(o.lastSent || !o.online) && (
          <p className="num text-paper/60 sm:ml-auto">
            {!o.online && `Tanks as of ${clock(renderedAt)}. `}
            {o.lastSent && `Last sent ${clock(o.lastSent)}.`}
          </p>
        )}
        {o.signedOut && (
          <a href="/sign-in?next=/app/floor" className="btn min-h-12 bg-white/10 px-5 text-paper hover:bg-white/15">
            Sign in
          </a>
        )}
        {o.others > 0 && <p className="w-full text-paper/60">{count(o.others)} from someone else on this phone. They send when that person signs in here.</p>}
      </div>
      {look.length > 0 && (
        <section aria-labelledby="look" className="mt-4 rounded-[18px] bg-spirit/10 p-4 ring-1 ring-spirit/30 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="look" className="font-serif text-xl font-semibold">
              {look.length === 1 ? "One entry needs a look" : `${look.length} entries need a look`}
            </h2>
            {look.length > 1 && (
              <button type="button" onClick={() => void tryAgain(look.map((e) => e.id))} className="btn min-h-12 bg-white/10 px-5 text-paper hover:bg-white/15">
                Try all again
              </button>
            )}
          </div>
          <p className="mt-1 text-sm text-paper/65">{look.length === 1 ? "It isn't in the ledger. It stays on this phone until you decide." : "They aren't in the ledger. They stay on this phone until you decide."}</p>
          <ul className="mt-3 divide-y divide-white/10">
            {look.map((e) => (
              <Look key={e.id} e={e} elsewhere={e.orgId !== orgId} />
            ))}
          </ul>
        </section>
      )}
      <NeedsConnection offline={o.ready && !o.online} />
    </>
  );
}

function Look({ e, elsewhere }: { e: OutboxEntry; elsewhere: boolean }) {
  const [asking, setAsking] = useState(false);
  const quiet = "btn min-h-12 bg-white/10 px-5 text-paper hover:bg-white/15";
  return (
    <li className="py-3.5">
      <EntryLine e={e} elsewhere={elsewhere} />
      <p className="mt-1.5 text-sm text-[#f3cf92]">{e.reason}</p>
      {asking ? (
        <div role="group" aria-label="Discard this entry" className="mt-3 flex flex-wrap items-center gap-2">
          <p className="w-full text-sm font-medium">Discard it? It will be gone for good and never reach the ledger.</p>
          <button type="button" onClick={() => void discard(e.id)} className="btn min-h-12 bg-bad px-5 text-white hover:bg-bad/85">
            Yes, discard
          </button>
          <button type="button" autoFocus onClick={() => setAsking(false)} className={quiet}>
            Keep it
          </button>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => void tryAgain([e.id])} className={quiet}>
            Try again
          </button>
          <button type="button" onClick={() => setAsking(true)} className="btn min-h-12 px-5 text-paper/75 hover:bg-white/10 hover:text-paper">
            Discard
          </button>
        </div>
      )}
    </li>
  );
}

function EntryLine({ e, elsewhere }: { e: OutboxEntry; elsewhere: boolean }) {
  return (
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium">{ENTRY_TITLES[e.kind]}</p>
      <p className="num text-sm break-words text-paper/70">{e.summary}</p>
      <p className="text-xs text-paper/60">
        {clock(e.madeAt)}
        {elsewhere && " · for another company"}
      </p>
    </div>
  );
}

const SHOWN = 5;
/** Entries the page doesn't show yet, at the top of "Your recent entries". */
export function WaitingEntries({ orgId }: { orgId: string }) {
  const o = useOutbox();
  const [all, setAll] = useState(false);
  const rows = o.entries.filter((e) => e.status !== "look");
  if (!rows.length) return null;
  return (
    <ul aria-label="On this phone" className="mt-3 divide-y divide-white/10 rounded-[14px] bg-white/[0.05] ring-1 ring-spirit/25">
      {(all ? rows : rows.slice(0, SHOWN)).map((e) => (
        <li key={e.id} className="flex items-center gap-3 px-4 py-3">
          <EntryLine e={e} elsewhere={e.orgId !== orgId} />
          <span className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${e.status === "sent" ? "bg-good/30 text-[#cfe3b4]" : "bg-spirit/15 text-[#f3cf92]"}`}>{e.status === "sent" ? "Sent" : "Waiting to send"}</span>
        </li>
      ))}
      {rows.length > SHOWN && (
        <li>
          <button type="button" onClick={() => setAll(!all)} className="min-h-12 w-full cursor-pointer px-4 text-left text-sm font-medium text-paper/80 hover:text-paper">
            {all ? "Show fewer" : `Show ${rows.length - SHOWN} more`}
          </button>
        </li>
      )}
    </ul>
  );
}

/** With no connection, a tap on something that needs one says so, and the floor stays open. */
function NeedsConnection({ offline }: { offline: boolean }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!offline) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const stop = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      setShown(true);
      clearTimeout(t);
      t = setTimeout(() => setShown(false), 4000);
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (a && a.origin === location.origin && a.pathname !== location.pathname) stop(e);
    };
    const submit = (e: SubmitEvent) => {
      if (!(e.target as HTMLElement).hasAttribute("data-outbox")) stop(e);
    };
    window.addEventListener("click", click, true);
    window.addEventListener("submit", submit, true);
    return () => {
      clearTimeout(t);
      setShown(false);
      window.removeEventListener("click", click, true);
      window.removeEventListener("submit", submit, true);
    };
  }, [offline]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 flex justify-center lg:bottom-8">
      {shown && <p className="rise rounded-full bg-paper px-5 py-3 text-sm font-medium text-ink shadow-lift-hi">That needs a connection. Logging work doesn&apos;t.</p>}
    </div>
  );
}
