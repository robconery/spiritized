import type { EntryKind, Field } from "@/core/floor/model/entries";
import { type OutboxEntry, type Receipt, heldBy, nextBatch, retryDelay, settle, shownBy } from "@/core/floor/model/outbox";
import { change, drop, put, readAll, readOne } from "./db";
import { settleOwner } from "./pages";

/**
 * The outbox on this phone. Every floor form goes through it: the entry is written to the phone
 * first, then sent. It sends when an entry is made, when the page opens or comes back into view,
 * when the connection returns, and on a short timer while anything waits.
 */
export type OutboxState = {
  /** Storage has been read and the first contact with the server is over. */
  ready: boolean;
  online: boolean;
  /** The phone has a network, but the server doesn't answer. */
  serverDown: boolean;
  signedOut: boolean;
  /** This person's entries, newest first. */
  entries: OutboxEntry[];
  /** Entries other people left on this phone. Only the number is ever shown. */
  others: number;
  held: ReturnType<typeof heldBy>;
  lastSent: string | null;
  /** Goes up when the page no longer shows the latest, and should be fetched again. */
  stale: number;
};

export const EMPTY: OutboxState = { ready: false, online: true, serverDown: false, signedOut: false, entries: [], others: 0, held: heldBy([]), lastSent: null, stale: 0 };
const SYNC = "/app/floor/sync";
const PATIENCE = 30_000;
/** A page older than this when the server is first reached came from the phone, so fetch it again. */
const FRESH = 60_000;

let state = EMPTY;
let me: { userId: string; orgId: string; renderedAt: string } | null = null;
let failures = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let running: Promise<void> | null = null;
let again = false;
let contacted = false;
const heard = new Set<() => void>();
const others = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("proofline-outbox");

export const subscribe = (fn: () => void) => (heard.add(fn), () => void heard.delete(fn));
export const snapshot = () => state;

function set(next: Partial<OutboxState>) {
  state = { ...state, ...next };
  heard.forEach((fn) => fn());
}

/** Reads the phone's storage again. `tell` lets other open tabs know. */
async function reload(tell = false) {
  if (!me) return;
  const { userId, orgId, renderedAt } = me;
  const all = await readAll("entries");
  const mine = all.filter((e) => e.userId === userId);
  const gone = mine.filter((e) => shownBy(e, renderedAt)).map((e) => e.id);
  if (gone.length) await drop("entries", gone);
  const entries = mine.filter((e) => !gone.includes(e.id)).sort((a, b) => b.seq - a.seq);
  const last = await readOne("meta", `sent|${userId}`);
  set({ entries, held: heldBy(entries.filter((e) => e.orgId === orgId)), others: all.filter((e) => e.userId !== userId && e.status !== "sent").length, lastSent: last?.value ?? null });
  if (tell) others?.postMessage("changed");
}

/** Starts, or tells the outbox the page now shows what the server had at `renderedAt`. */
export async function start(who: { userId: string; orgId: string; renderedAt: string }) {
  const first = !me;
  me = who;
  if (first) {
    others?.addEventListener("message", () => void reload().catch(() => {}));
    window.addEventListener("online", () => void flush());
    window.addEventListener("offline", () => set({ online: false, serverDown: false }));
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void flush());
  }
  await settleOwner(who.userId, who.orgId);
  await reload().catch(() => {});
  await flush();
}

/** Puts a submitted form in the outbox. Rejects only when the phone can't store it. */
export async function log(kind: EntryKind, fields: Field[], summary: string): Promise<string> {
  if (!me) throw new Error("The outbox hasn't started.");
  const now = new Date();
  const id = crypto.randomUUID();
  const seq = Math.max(now.getTime(), (state.entries[0]?.seq ?? 0) + 1);
  await put("entries", { id, orgId: me.orgId, userId: me.userId, kind, fields, madeAt: now.toISOString(), localDate: localDay(now), seq, status: "waiting", reason: null, sentAt: null, summary });
  // Ask the browser not to clear this storage when the phone runs low.
  void navigator.storage?.persist?.().catch(() => false);
  await reload(true);
  return id;
}

/** Sends now, and gives up waiting (never sending) after `ms`. Resolves with the entry as it stands. */
export async function sendAndWait(id: string, ms: number): Promise<OutboxEntry | undefined> {
  if (navigator.onLine) await Promise.race([flush(), new Promise((yes) => setTimeout(yes, ms))]);
  else set({ online: false, serverDown: false });
  return state.entries.find((e) => e.id === id);
}

export async function tryAgain(ids: string[]) {
  await change(ids, (e) => ({ ...e, status: "waiting", reason: null }));
  await reload(true);
  await flush();
}

export async function discard(id: string) {
  await drop("entries", [id]);
  await reload(true);
}

/** This person's entries the ledger doesn't have yet. For the account page, where the outbox isn't running. */
export async function unsentFor(userId: string): Promise<number> {
  return (await readAll("entries").catch(() => [])).filter((e) => e.userId === userId && e.status !== "sent").length;
}

/** The calendar day on this phone. */
export function localDay(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Sends everything that waits. One run at a time, across tabs too. */
export function flush(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  clearTimeout(timer);
  const run = async () => {
    do {
      again = false;
      await sendAll();
    } while (again);
  };
  running = (navigator.locks ? navigator.locks.request("proofline-outbox", run).then(() => {}) : run())
    .catch(() => lost())
    .finally(() => {
      running = null;
      set({ ready: true });
      if (again) void flush();
    });
  return running;
}

async function sendAll() {
  if (!me) return;
  const { userId } = me;
  let sent = false;
  for (;;) {
    const waiting = (await readAll("entries")).filter((e) => e.userId === userId && e.status === "waiting");
    const batch = nextBatch(waiting);
    if (!batch.length) break;
    const res = await call({ userId, more: waiting.length > batch.length, entries: batch.map(({ id, orgId, kind, fields, madeAt, localDate }) => ({ id, orgId, kind, fields, madeAt, localDate })) });
    if (!res) return;
    const receipts = new Map((res.results ?? []).map((r) => [r.id, r]));
    if (!batch.some((e) => receipts.has(e.id))) return lost();
    await change(batch.map((e) => e.id), (e) => settle(e, receipts.get(e.id), res.at));
    if ([...receipts.values()].some((r) => r.ok)) {
      sent = true;
      await put("meta", { key: `sent|${userId}`, value: res.at });
    }
    await reload(true);
  }
  if (sent) set({ stale: state.stale + 1 });
  // Nothing to send: still find out whether the server can be reached, and who is signed in.
  else if (!contacted || !state.online || state.signedOut) await call(null);
}

type Answer = { at: string; userId?: string | null; results?: Receipt[] };

/** One request. Null when it didn't get through, or nobody is signed in; the entries keep waiting. */
async function call(body: unknown): Promise<Answer | null> {
  let answer: Answer;
  try {
    const res = await fetch(SYNC, { cache: "no-store", signal: AbortSignal.timeout(PATIENCE), ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
    if (res.status === 401) return signedOut();
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    answer = (await res.json()) as Answer; // a hotel sign-in page isn't JSON, and counts as no connection
    if (typeof answer.at !== "string") throw new Error("Not our server.");
  } catch {
    lost();
    return null;
  }
  if (!body && answer.userId !== me?.userId) return signedOut();
  const old = !contacted && me !== null && Date.parse(answer.at) - Date.parse(me.renderedAt) > FRESH;
  const back = contacted && !state.online;
  contacted = true;
  failures = 0;
  set({ online: true, serverDown: false, signedOut: false, stale: state.stale + (old || back ? 1 : 0) });
  return answer;
}

function signedOut() {
  set({ online: true, serverDown: false, signedOut: true });
  return null;
}

function lost() {
  failures++;
  set({ online: false, serverDown: navigator.onLine });
  clearTimeout(timer);
  timer = setTimeout(() => (document.visibilityState === "visible" ? void flush() : undefined), retryDelay(failures) * 1000);
}
