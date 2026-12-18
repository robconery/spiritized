"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type CardResult, postCardAction, undoCardAction } from "./actions";
import { Markdown } from "./md";

type Look = { id: string; title: string; done: boolean; ok: boolean };
type Card = { id: string; tool: string; title: string; line: string; args: Record<string, unknown>; state: "ready" | "posting" | "posted" | "failed" | "undoing" | "undone"; message?: string; entryIds?: string[] };
type Msg = { id: string; role: "user" | "assistant"; text: string; looks: Look[]; cards: Card[]; error?: string; pending?: boolean };

type Event =
  | { type: "text"; delta: string }
  | { type: "looking"; id: string; title: string }
  | { type: "looked"; id: string; ok: boolean }
  | { type: "card"; id: string; tool: string; title: string; line: string; args: Record<string, unknown> }
  | { type: "error"; message: string }
  | { type: "done" };

type SpeechCtor = new () => { lang: string; interimResults: boolean; continuous: boolean; onresult: (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void; onend: () => void; onerror: () => void; start: () => void; stop: () => void };

const uid = () => Math.random().toString(36).slice(2, 11);

/** Ask: the conversation, the question bar with its microphone, and the tap-to-post cards. */
type AiState = { source: "company" | "app" | "practice" | "broken"; name: string | null; canConnect: boolean };

export function AskChat({ orgId, company, greeting, ai, starters }: { orgId: string; company: string; greeting: string; ai: AiState; starters: string[] }) {
  const storeKey = `proofline-ask-${orgId}`;
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [canSpeak, setCanSpeak] = useState(false);
  const abort = useRef<AbortController | null>(null);
  const recRef = useRef<InstanceType<SpeechCtor> | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const loaded = useRef(false);

  // Pick up the conversation where it was left on this device.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storeKey) ?? "[]") as Msg[];
      if (Array.isArray(saved)) setMsgs(saved.map((m) => ({ ...m, pending: false, cards: m.cards.map((c) => (c.state === "posting" || c.state === "undoing" ? { ...c, state: "ready" } : c)) })));
    } catch {
      /* a broken save starts fresh */
    }
    loaded.current = true;
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    setCanSpeak(Boolean(w.SpeechRecognition ?? w.webkitSpeechRecognition));
  }, [storeKey]);

  useEffect(() => {
    if (loaded.current && !busy) localStorage.setItem(storeKey, JSON.stringify(msgs.slice(-40)));
  }, [msgs, busy, storeKey]);

  // Follow the answer as it is written, unless they scrolled up to read.
  useEffect(() => {
    if (!msgs.length) return;
    const nearBottom = window.innerHeight + window.scrollY > document.body.scrollHeight - 240;
    if (nearBottom || busy) window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
  }, [msgs, busy]);

  const patchLast = useCallback((f: (m: Msg) => Msg) => setMsgs((all) => all.map((m, n) => (n === all.length - 1 ? f(m) : m))), []);

  const ask = useCallback(
    async (question: string) => {
      const q = question.trim();
      if (!q || busy) return;
      setDraft("");
      setBusy(true);
      const history = [...msgs, { id: "", role: "user" as const, text: q, looks: [], cards: [] }]
        .filter((m) => m.text.trim() && !m.error)
        .map((m) => ({ role: m.role, text: m.cards.length ? `${m.text}\n\n[Cards shown: ${m.cards.map((c) => `${c.line} (${c.state})`).join("; ")}]` : m.text }));
      setMsgs((all) => [...all, { id: uid(), role: "user", text: q, looks: [], cards: [] }, { id: uid(), role: "assistant", text: "", looks: [], cards: [], pending: true }]);
      const ctrl = new AbortController();
      abort.current = ctrl;
      try {
        const res = await fetch("/app/ask/stream", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines: history }), signal: ctrl.signal });
        if (!res.ok || !res.body || !(res.headers.get("content-type") ?? "").includes("ndjson")) {
          const why = res.status === 400 ? ((await res.json().catch(() => null)) as { error?: string } | null)?.error : null;
          throw new Error(why ?? (res.redirected ? "You were signed out. Sign in again to keep asking." : "Couldn't reach Proofline. Check the connection and ask again."));
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          const parts = buf.split("\n");
          buf = parts.pop() ?? "";
          for (const p of parts) if (p.trim()) apply(JSON.parse(p) as Event);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") patchLast((m) => ({ ...m, error: (err as Error).message }));
      } finally {
        patchLast((m) => ({ ...m, pending: false, text: m.text || (m.cards.length || m.error ? m.text : ctrl.signal.aborted ? "Stopped." : m.text) }));
        abort.current = null;
        setBusy(false);
        requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
      }

      function apply(e: Event) {
        if (e.type === "text") patchLast((m) => ({ ...m, text: m.text + e.delta }));
        else if (e.type === "looking") patchLast((m) => ({ ...m, looks: [...m.looks, { id: e.id, title: e.title, done: false, ok: true }] }));
        else if (e.type === "looked") patchLast((m) => ({ ...m, looks: m.looks.map((l) => (l.id === e.id ? { ...l, done: true, ok: e.ok } : l)) }));
        else if (e.type === "card") patchLast((m) => ({ ...m, cards: [...m.cards, { id: e.id, tool: e.tool, title: e.title, line: e.line, args: e.args, state: "ready" }] }));
        else if (e.type === "error") patchLast((m) => ({ ...m, error: e.message }));
      }
    },
    [busy, msgs, patchLast],
  );

  const setCard = (cardId: string, f: (c: Card) => Card) => setMsgs((all) => all.map((m) => (m.cards.some((c) => c.id === cardId) ? { ...m, cards: m.cards.map((c) => (c.id === cardId ? f(c) : c)) } : m)));

  const post = async (c: Card) => {
    setCard(c.id, (x) => ({ ...x, state: "posting", message: undefined }));
    let r: CardResult;
    try {
      r = await postCardAction(c.tool, c.args);
    } catch {
      r = { ok: false, message: "Couldn't post that. Check the connection and tap again." };
    }
    setCard(c.id, (x) => ({ ...x, state: r.ok ? "posted" : "failed", message: r.message, entryIds: r.entryIds }));
  };

  const undo = async (c: Card) => {
    if (!c.entryIds?.length) return;
    setCard(c.id, (x) => ({ ...x, state: "undoing" }));
    const r = await undoCardAction(c.entryIds).catch(() => ({ ok: false, message: "Couldn't undo. Try again from the ledger." }));
    setCard(c.id, (x) => ({ ...x, state: r.ok ? "undone" : "posted", message: r.message }));
  };

  const listen = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    recRef.current = rec;
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    let final = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let n = e.resultIndex; n < e.results.length; n++) {
        const r = e.results[n];
        if (r.isFinal) final += r[0].transcript;
        else interim += r[0].transcript;
      }
      setHeard(final + interim);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => {
      setListening(false);
      setHeard("");
      // Hands are busy on the floor: what was said is asked straight away.
      if (final.trim()) void ask(final);
    };
    setHeard("");
    setListening(true);
    rec.start();
  };

  const clear = () => {
    abort.current?.abort();
    setMsgs([]);
    localStorage.removeItem(storeKey);
    input.current?.focus();
  };

  const empty = msgs.length === 0;

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-13rem)] max-w-[760px] flex-col lg:min-h-[calc(100dvh-8.5rem)]">
      <div className="flex items-center justify-between gap-3">
        <h1 className={empty ? "sr-only" : "min-w-0 truncate font-serif text-[19px] leading-tight font-semibold tracking-[-0.02em] sm:text-[22px]"}>Ask {company}</h1>
        {!empty && (
          <button type="button" onClick={clear} className="btn-ghost min-h-10 px-3 text-[13px]">
            <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
            New question
          </button>
        )}
      </div>

      {empty ? (
        <div className="flex flex-1 flex-col justify-center py-4 sm:py-8">
          <div className="mx-auto w-full max-w-[560px] text-center">
            <Still />
            <p className="mt-4 font-serif text-[34px] sm:mt-6 leading-[1.08] font-semibold tracking-[-0.03em] text-balance sm:text-[42px]">{greeting}</p>
            <p className="mx-auto mt-3 max-w-[40ch] text-[15px] leading-relaxed text-ink-2 text-pretty">
              Ask about any tank, barrel or number in your books. Say a reading out loud and it comes back as a card to post.
            </p>
            <ul className="mt-7 grid gap-2 text-left sm:grid-cols-2">
              {starters.map((s, n) => (
                <li key={s} style={{ animationDelay: `${120 + n * 60}ms` }} className="rise">
                  <button type="button" onClick={() => ask(s)} className="card-link group flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left text-[14px] font-medium text-ink">
                    <span className="flex-1">{s}</span>
                    <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0 text-ink-4 transition-[color,transform] duration-200 group-hover:translate-x-0.5 group-hover:text-accent" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14M13 6l6 6-6 6" />
                    </svg>
                  </button>
                </li>
              ))}
            </ul>
            <AiBadge ai={ai} />
          </div>
        </div>
      ) : (
        <ol aria-live="polite" aria-busy={busy} className="flex-1 space-y-6 py-6">
          {msgs.map((m) => (
            <li key={m.id}>{m.role === "user" ? <Question text={m.text} /> : <Answer m={m} onPost={post} onUndo={undo} />}</li>
          ))}
        </ol>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask(draft);
        }}
        className="sticky bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-10 mt-2 lg:bottom-6"
      >
        <div className="rounded-[26px] bg-card p-1.5 shadow-lift-hi ring-1 ring-line transition-shadow focus-within:ring-accent/40">
          {listening && (
            <p className="flex items-center gap-2 px-3 pt-2 pb-1 text-[13px] text-ink-2" aria-live="polite">
              <Waves />
              <span className="min-w-0 truncate">{heard || "Listening. Say a question or a reading, like “FV-2, gravity 1.010, 82 degrees”."}</span>
            </p>
          )}
          <div className="flex items-end gap-1.5">
            <label htmlFor="ask-input" className="sr-only">
              Ask about your distillery
            </label>
            <textarea
              id="ask-input"
              ref={input}
              value={draft}
              rows={1}
              maxLength={2000}
              onChange={(e) => {
                setDraft(e.target.value);
                e.target.style.height = "auto";
                e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void ask(draft);
                }
              }}
              placeholder={busy ? "Answering…" : "Ask your distillery"}
              className="max-h-40 min-h-12 flex-1 resize-none bg-transparent px-3.5 py-3 text-[16px] leading-6 text-ink placeholder:text-ink-4 focus:outline-none"
            />
            {canSpeak && (
              <button
                type="button"
                onClick={listen}
                disabled={busy}
                aria-pressed={listening}
                aria-label={listening ? "Stop listening" : "Speak a question"}
                className="relative grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-ink-2 transition-[background-color,color,transform] duration-150 hover:bg-ink/[0.05] hover:text-ink active:scale-95 disabled:opacity-40 aria-pressed:bg-char aria-pressed:text-spirit"
              >
                {listening && <span aria-hidden className="absolute inset-0 animate-ping rounded-full bg-spirit/25 motion-reduce:hidden" />}
                <svg aria-hidden viewBox="0 0 24 24" className="relative size-[22px]" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="3" width="6" height="11" rx="3" />
                  <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
                </svg>
              </button>
            )}
            {busy ? (
              <button type="button" onClick={() => abort.current?.abort()} aria-label="Stop answering" className="btn-secondary size-12 shrink-0 px-0">
                <span aria-hidden className="size-3.5 rounded-[3px] bg-ink" />
              </button>
            ) : (
              <button type="submit" disabled={!draft.trim()} aria-label="Ask" className="btn-primary size-12 shrink-0 px-0">
                <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </button>
            )}
          </div>
        </div>
        <p className="mt-2 hidden text-center text-[11.5px] text-ink-4 sm:block">Answers come from your ledger. Nothing posts until you tap Post.</p>
      </form>
    </div>
  );
}

/** Which AI answers, and the way to connect one when none is. */
function AiBadge({ ai }: { ai: AiState }) {
  if (ai.source === "company" || ai.source === "app")
    return (
      <p className="mt-6 inline-flex items-center gap-2 text-xs text-ink-3">
        <span aria-hidden className="size-1.5 rounded-full bg-good" />
        Answering with {ai.name}
        {ai.source === "company" ? " on your company's account" : ""}
      </p>
    );
  const text = ai.source === "broken" ? `Your ${ai.name ?? "AI"} key needs reconnecting.` : "Practice mode: simple questions only.";
  return (
    <p className="mx-auto mt-6 inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-full bg-spirit/15 px-3.5 py-1.5 text-xs font-medium text-warn">
      <span aria-hidden className="size-1.5 rounded-full bg-spirit" />
      {text}
      {ai.canConnect ? (
        <a href="/app/connect#built-in" className="font-semibold text-accent underline decoration-accent/30 underline-offset-2 hover:decoration-accent">
          Connect Claude or ChatGPT
        </a>
      ) : (
        <span>An owner can connect Claude or ChatGPT.</span>
      )}
    </p>
  );
}

function Question({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <p className="max-w-[85%] rounded-[20px] rounded-br-md bg-char px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-paper">{text}</p>
    </div>
  );
}

function Answer({ m, onPost, onUndo }: { m: Msg; onPost: (c: Card) => void; onUndo: (c: Card) => void }) {
  const thinking = m.pending && !m.text && !m.cards.length;
  return (
    <div className="flex gap-3">
      <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-card shadow-lift">
        <Drop active={Boolean(m.pending)} />
      </span>
      <div className="min-w-0 flex-1 space-y-3 pt-1">
        {m.looks.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Looked at">
            {m.looks.map((l) => (
              <li key={l.id} className={`inline-flex items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1.5 text-[12px] font-medium ${l.ok ? "bg-sunk text-ink-2" : "bg-bad/10 text-bad"}`}>
                <Gauge done={l.done} />
                {l.title}
              </li>
            ))}
          </ul>
        )}
        {thinking && !m.looks.length && <p className="text-[15px] text-ink-3">Looking…</p>}
        {m.text && (
          <div className={`text-[15px] leading-relaxed text-ink-2 ${m.pending ? "after:ml-0.5 after:inline-block after:h-4 after:w-[2px] after:translate-y-0.5 after:animate-pulse after:bg-accent after:content-['']" : ""}`}>
            <Markdown text={m.text} />
          </div>
        )}
        {m.cards.map((c) => (
          <ProposalCard key={c.id} c={c} onPost={onPost} onUndo={onUndo} />
        ))}
        {m.error && <p className="rounded-xl bg-bad/[0.07] px-3.5 py-2.5 text-[14px] text-bad">{m.error}</p>}
      </div>
    </div>
  );
}

function ProposalCard({ c, onPost, onUndo }: { c: Card; onPost: (c: Card) => void; onUndo: (c: Card) => void }) {
  const [title, ...facts] = c.line.split(" · ");
  const posted = c.state === "posted" || c.state === "undoing";
  return (
    <div className={`relative overflow-hidden rounded-[18px] p-4 transition-colors duration-300 sm:p-5 ${c.state === "undone" ? "bg-sunk text-ink-3" : "bg-char text-paper shadow-lift"}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className={`text-[11.5px] font-medium tracking-[0.06em] uppercase ${c.state === "undone" ? "text-ink-4" : "text-spirit"}`}>{posted ? "Posted to the ledger" : c.state === "undone" ? "Undone" : "Waiting for your tap"}</p>
          <p className="mt-1 font-serif text-[19px] leading-snug font-semibold tracking-[-0.015em]">{title || c.title}</p>
          {facts.length > 0 && (
            <ul className="mt-2.5 flex flex-wrap gap-1.5">
              {facts.map((f) => (
                <li key={f} className={`num rounded-full px-2.5 py-1 text-[12.5px] ${c.state === "undone" ? "bg-ink/5" : "bg-white/[0.08] text-paper/85"}`}>
                  {f}
                </li>
              ))}
            </ul>
          )}
        </div>
        {posted && (
          <span aria-hidden className="stamp stamp-land mt-1 shrink-0 border-spirit text-spirit">
            Posted
          </span>
        )}
      </div>
      {c.message && c.state !== "ready" && <p className={`mt-3 text-[13.5px] ${c.state === "failed" ? "text-[#f3a58f]" : c.state === "undone" ? "text-ink-3" : "text-paper/70"}`}>{c.message}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {(c.state === "ready" || c.state === "failed" || c.state === "posting") && (
          <button type="button" onClick={() => onPost(c)} disabled={c.state === "posting"} className="btn-primary min-h-12 px-6">
            {c.state === "posting" ? "Posting…" : c.state === "failed" ? "Try again" : "Post"}
          </button>
        )}
        {posted && c.entryIds && c.entryIds.length > 0 && (
          <button type="button" onClick={() => onUndo(c)} disabled={c.state === "undoing"} className="btn min-h-11 bg-white/10 px-5 text-paper hover:bg-white/15">
            {c.state === "undoing" ? "Undoing…" : "Undo"}
          </button>
        )}
      </div>
    </div>
  );
}

/** A small glass gauge that fills with spirit when a lookup comes back. */
function Gauge({ done }: { done: boolean }) {
  return (
    <span aria-hidden className="relative h-3.5 w-2 overflow-hidden rounded-full bg-card ring-1 ring-line-2">
      <span className={`absolute inset-x-0 bottom-0 rounded-full bg-spirit transition-[height] duration-500 ease-[var(--ease-out-soft)] ${done ? "h-full" : "h-1/3 animate-pulse"}`} />
    </span>
  );
}

function Drop({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={`size-4 ${active ? "animate-pulse text-accent" : "text-spirit-2"}`} fill="currentColor">
      <path d="M12 3c3 3.2 5.5 6.3 5.5 9.6a5.5 5.5 0 0 1-11 0C6.5 9.3 9 6.2 12 3z" />
    </svg>
  );
}

function Waves() {
  return (
    <span aria-hidden className="flex h-4 items-center gap-[3px]">
      {[0, 1, 2, 3].map((n) => (
        <span key={n} style={{ animationDelay: `${n * 110}ms` }} className="h-full w-[3px] origin-center animate-pulse rounded-full bg-accent" />
      ))}
    </span>
  );
}

/** The empty screen's picture: a pot still, its spirit line rising. */
function Still() {
  return (
    <svg viewBox="0 0 120 96" aria-hidden className="mx-auto h-16 w-auto sm:h-24">
      <defs>
        <linearGradient id="ask-spirit" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="var(--color-spirit-2)" />
          <stop offset="1" stopColor="var(--color-spirit)" />
        </linearGradient>
        <clipPath id="ask-pot">
          <path d="M30 88c-10 0-16-9-16-22 0-16 13-28 30-31V22h12v13c17 3 30 15 30 31 0 13-6 22-16 22z" />
        </clipPath>
      </defs>
      <path d="M50 22c0-8 6-12 14-12h26c8 0 12 4 12 10v34" fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinecap="round" />
      <path d="M102 54v8" stroke="var(--color-ink-4)" strokeWidth="3" strokeLinecap="round" />
      <g clipPath="url(#ask-pot)">
        <rect x="0" y="0" width="120" height="96" fill="var(--color-card)" />
        <rect x="0" y="56" width="120" height="40" fill="url(#ask-spirit)" className="ask-pour" />
      </g>
      <path d="M30 88c-10 0-16-9-16-22 0-16 13-28 30-31V22h12v13c17 3 30 15 30 31 0 13-6 22-16 22z" fill="none" stroke="var(--color-accent)" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="102" cy="70" r="2.6" fill="var(--color-spirit)" className="ask-drip" />
    </svg>
  );
}
