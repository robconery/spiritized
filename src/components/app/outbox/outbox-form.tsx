"use client";

import { Fragment, createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DarkField, darkBtn, darkField } from "@/components/app/floor-ui";
import { draftKey, dropDraft, loadDraft, saveDraft } from "@/app/lib/device/drafts";
import { discard, localDay, log, sendAndWait } from "@/app/lib/device/outbox";
import type { EntryKind, Field } from "@/core/floor/model/entries";
import { summarize } from "@/core/floor/model/outbox";
import { useAwake } from "./use-outbox";

const Busy = createContext(false);
type Note = { tone: "good" | "wait" | "bad"; text: string };
const TONES = { good: "bg-good/25 text-[#cfe3b4]", wait: "bg-spirit/15 text-[#f3cf92]", bad: "bg-bad/30 text-[#ffd2c7]" };
/** How long a form waits for the server before it says "waiting to send" and gets out of the way. */
const PATIENCE = 5_000;

/**
 * A floor form. What is typed is kept on the phone as it is typed. Submitting puts the entry in
 * the outbox, which sends it now or when there is a connection. Every named field goes along.
 */
export function OutboxForm({ kind, sent, owner, children, className }: { kind: EntryKind; sent: string; owner: { userId: string; orgId: string }; children: React.ReactNode; className?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const [round, setRound] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note | null>(null);
  const [restored, setRestored] = useState(false);
  const key = draftKey(owner.userId, owner.orgId, kind);
  const { forget, keep } = useDraft(form, key, round, () => setRestored(true));

  const clear = () => {
    forget();
    setRestored(false);
    setRound((n) => n + 1);
  };

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault();
    const el = form.current;
    if (!el || busy) return;
    setBusy(true);
    setNote(null);
    const fields = fieldsOf(el);
    try {
      const id = await log(kind, fields, summarize(tidy(fields), namesIn(el)));
      forget(); // the outbox has it now; a form filled in again after a crash would log it twice
      const entry = await sendAndWait(id, PATIENCE);
      if (entry?.status === "look") {
        // Refused while the form is still open: leave it filled in, so it can be put right here.
        await discard(id);
        keep();
        setNote({ tone: "bad", text: entry.reason ?? "That didn't go through." });
      } else {
        clear();
        setNote(entry?.status === "waiting" ? { tone: "wait", text: "Saved on this phone. Waiting to send." } : { tone: "good", text: sent });
      }
    } catch {
      setNote({ tone: "bad", text: "This phone couldn't save the entry. Free up some space, then try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <form ref={form} data-outbox onSubmit={(e) => void submit(e)} className={className}>
      <Busy value={busy}>
        <Fragment key={round}>{children}</Fragment>
      </Busy>
      {restored && (
        <p className="col-span-full flex flex-wrap items-center justify-between gap-x-3 rounded-lg bg-white/[0.06] pl-3 text-sm text-paper/75">
          We kept what you typed.
          <button type="button" onClick={clear} className="btn-ghost min-h-12 px-4 text-paper hover:bg-white/10 hover:text-paper">
            Clear the form
          </button>
        </p>
      )}
      {note && (
        <p role={note.tone === "bad" ? "alert" : "status"} className={`col-span-full rounded-lg px-3 py-2 text-sm ${TONES[note.tone]}`}>
          {note.text}
        </p>
      )}
    </form>
  );
}

/** Submits an outbox form. It waits until the page is awake, so no entry is lost while it loads. */
export function LogButton({ children }: { children: React.ReactNode }) {
  const busy = useContext(Busy);
  const awake = useAwake();
  return (
    <button type="submit" disabled={busy || !awake} aria-busy={busy} className={darkBtn}>
      {busy ? "Saving…" : children}
    </button>
  );
}

const onView = (fn: () => void) => (document.addEventListener("visibilitychange", fn), () => document.removeEventListener("visibilitychange", fn));

/** The day the work happened. Follows today on the phone, even on a page kept from yesterday, until someone picks a day. */
export function WhenField({ today }: { today: string }) {
  const now = useSyncExternalStore(onView, () => localDay(), () => today);
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <DarkField label="When">
      <input type="date" name="at" value={picked ?? now} max={now} required onChange={(e) => setPicked(e.target.value === now ? null : e.target.value)} className={darkField} />
    </DarkField>
  );
}

// ---------- the form as it stands ----------

type Control = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

/** Every named value, except today's date: with no date, the entry carries the moment it was made. */
function fieldsOf(form: HTMLFormElement): Field[] {
  const today = localDay();
  return [...new FormData(form)].flatMap(([k, v]): Field[] => (typeof v === "string" && !(k === "at" && v === today) ? [[k, v]] : []));
}

/** Leaves out cuts with no volume, whose receiver is still filled in. */
const tidy = (fields: Field[]) => {
  const empty = new Set(fields.filter(([k, v]) => k.endsWith("_wg") && !v.trim()).map(([k]) => k.slice(0, -3)));
  return fields.filter(([k]) => !empty.has(k.split("_")[0]));
};

/** What the form calls its fields and choices, for the lists. */
function namesIn(form: HTMLFormElement): Map<string, string> {
  const names = new Map<string, string>();
  for (const el of form.elements as Iterable<Element> & HTMLFormControlsCollection) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.name) continue;
    const label = el.labels?.[0]?.querySelector("span")?.textContent?.trim();
    if (el instanceof HTMLSelectElement) for (const o of el.options) names.set(`${el.name}=${o.value}`, (o.textContent ?? "").split(" · ")[0].trim());
    else if (el.type === "checkbox" && label) names.set(`${el.name}=${el.value}`, label);
    const cut = /^(heads|hearts|tails)_/.exec(el.name)?.[1];
    if (label && el.type !== "checkbox" && el.type !== "hidden") names.set(`label:${el.name}`, cut ? `${cut} ${label.toLowerCase()}` : label);
  }
  return names;
}

/** Saves the form as it is typed, and puts it back after a reload or a dead battery. */
function useDraft(form: React.RefObject<HTMLFormElement | null>, key: string, round: number, onRestored: () => void) {
  const last = useRef("");
  const blank = useRef("");
  const paused = useRef(false);
  const restored = useRef(onRestored);
  useEffect(() => {
    restored.current = onRestored;
  });

  const flushDraft = () => {
    if (!form.current || paused.current) return;
    const fields = fieldsOf(form.current);
    const now = JSON.stringify(fields);
    if (now === last.current) return;
    last.current = now;
    void (now === blank.current ? dropDraft(key) : saveDraft(key, fields));
  };
  const save = useRef(flushDraft);
  useEffect(() => {
    save.current = flushDraft;
  });

  useEffect(() => {
    const el = form.current;
    if (!el) return;
    paused.current = false;
    blank.current = last.current = JSON.stringify(fieldsOf(el));
    let soon: ReturnType<typeof setTimeout> | undefined;
    let touched = false;
    const typed = () => {
      touched = true;
      clearTimeout(soon);
      soon = setTimeout(() => save.current(), 250);
    };
    const leave = () => save.current();
    el.addEventListener("input", typed);
    window.addEventListener("pagehide", leave);
    // Values can change without typing (a spoken reading), so look now and then while the form is open.
    const look = setInterval(() => el.closest("details")?.open !== false && save.current(), 1500);
    if (round === 0)
      void loadDraft(key).then((fields) => {
        if (!fields || touched || !el.isConnected) return;
        fillIn(el, fields);
        const task = el.closest("details");
        if (task) task.open = true;
        restored.current();
      });
    return () => {
      clearTimeout(soon);
      clearInterval(look);
      el.removeEventListener("input", typed);
      window.removeEventListener("pagehide", leave);
    };
  }, [form, key, round]);

  return {
    /** Drops the draft and stops saving until the form starts over or is kept. */
    forget: () => {
      paused.current = true;
      void dropDraft(key);
    },
    keep: () => {
      paused.current = false;
      last.current = "";
      flushDraft();
    },
  };
}

/** Puts values back the way typing would, so fields that React controls hear about it too. */
function fillIn(form: HTMLFormElement, fields: Field[]) {
  for (const el of form.elements as Iterable<Element> & HTMLFormControlsCollection) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) || !el.name || el.type === "hidden") continue;
    if (el instanceof HTMLInputElement && el.type === "checkbox") {
      if (el.checked !== fields.some(([k, v]) => k === el.name && v === el.value)) el.click();
      continue;
    }
    const value = fields.find(([k]) => k === el.name)?.[1];
    if (value === undefined || value === el.value || (el instanceof HTMLSelectElement && ![...el.options].some((o) => o.value === value && !o.disabled))) continue;
    setNative(el, value);
  }
}

function setNative(el: Control, value: string) {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
