"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/app/app/act";

type Action = (prev: FormState, form: FormData) => Promise<FormState>;
const Pending = createContext(false);

/**
 * A form posting to a server action, with the action's message shown under it. Resets on success
 * unless told not to. A refusal leaves what was typed: React empties a form after its action, so
 * this one sends the action itself.
 */
export function ActionForm({
  action,
  children,
  className,
  keep = false,
  tone = "light",
  onDone,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  keep?: boolean;
  tone?: "light" | "dark";
  onDone?: () => void;
}) {
  const [state, run, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (!keep) ref.current?.reset();
      onDone?.();
    }
  }, [state, keep, onDone]);
  const send = (e: React.SyntheticEvent<HTMLFormElement, SubmitEvent>) => {
    e.preventDefault();
    if (pending) return;
    const form = new FormData(e.currentTarget, e.nativeEvent.submitter);
    startTransition(() => run(form));
  };
  return (
    <form ref={ref} action={run} onSubmit={send} className={className}>
      <Pending value={pending}>{children}</Pending>
      {state && (
        <p
          role={state.ok ? "status" : "alert"}
          className={`mt-3 rounded-lg px-3 py-2 text-sm ${
            tone === "dark" ? (state.ok ? "bg-good/25 text-[#cfe3b4]" : "bg-bad/30 text-[#ffd2c7]") : state.ok ? "bg-good/10 text-good" : "bg-bad/10 text-bad"
          }`}
        >
          {state.message}
        </p>
      )}
    </form>
  );
}

/** A submit button that shows it is working. */
export function Submit({ children, className = "btn-primary", pendingText }: { children: React.ReactNode; className?: string; pendingText?: string }) {
  const status = useFormStatus();
  const pending = useContext(Pending) || status.pending;
  return (
    <button type="submit" disabled={pending} className={className} aria-busy={pending}>
      {pending ? (pendingText ?? "Saving…") : children}
    </button>
  );
}
