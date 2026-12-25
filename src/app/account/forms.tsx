"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useRef, useState } from "react";
import { authClient } from "../lib/auth-client";
import { unsentFor } from "../lib/device/outbox";
import { forgetDevice, wipeDevice } from "../lib/device/pages";
import { deleteAccountAction, renameAction, type FormState } from "./actions";

function Message({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <p role={state.ok ? "status" : "alert"} className={`text-sm ${state.ok ? "text-good" : "text-bad"}`}>
      {state.message}
    </p>
  );
}

/**
 * The profile picture: shows it, uploads a new one to /account/avatar (stored in R2)
 * and removes it. Copy this for any other upload.
 */
export function AvatarForm({ image, initial }: { image: string | null; initial: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"saving" | "removing" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE", body?: File) {
    setBusy(method === "POST" ? "saving" : "removing");
    setError(null);
    try {
      const res = await fetch("/account/avatar", { method, body });
      const result = (await res.json()) as { ok: boolean; message: string };
      if (result.ok) router.refresh();
      else setError(result.message);
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
    } finally {
      setBusy(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">Picture</p>
      <div className="flex items-center gap-4">
        <span className="grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-sunk text-lg font-semibold text-ink-2 outline -outline-offset-1 outline-ink/10">
          {image ? (
            <img src={image} alt="" className="size-full object-cover" />
          ) : (
            <span aria-hidden>{initial}</span>
          )}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={input}
            id="avatar"
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void send("POST", file);
            }}
          />
          <button type="button" disabled={busy !== null} className="btn-secondary" onClick={() => input.current?.click()}>
            {busy === "saving" ? "Uploading…" : image ? "Change picture" : "Add a picture"}
          </button>
          {image && (
            <button type="button" disabled={busy !== null} className="btn text-ink-2 hover:bg-sunk hover:text-ink" onClick={() => void send("DELETE")}>
              {busy === "removing" ? "Removing…" : "Remove"}
            </button>
          )}
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : (
        <p className="text-sm text-ink-3">PNG, JPEG, WebP or GIF, up to 2 MB.</p>
      )}
    </div>
  );
}

export function NameForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState(renameAction, null);
  return (
    <form action={action} className="space-y-2">
      <label htmlFor="name" className="block text-sm font-medium">
        Name
      </label>
      <div className="flex gap-2">
        <input id="name" name="name" defaultValue={name} maxLength={80} placeholder="Your name" className="field" />
        <button type="submit" disabled={pending} className="btn-secondary shrink-0">
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}

/** Signs out, and clears the floor from this phone. Entries that haven't been sent are never thrown away, so it says so first. */
export function SignOutButton({ userId }: { userId: string }) {
  const [unsent, setUnsent] = useState(0);
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    await authClient.signOut();
    await forgetDevice();
    window.location.assign("/");
  };
  if (unsent)
    return (
      <div role="group" aria-label="Sign out" className="space-y-3">
        <p role="alert" className="text-sm text-ink-2">
          {unsent === 1 ? "One floor entry hasn't" : `${unsent} floor entries haven't`} been sent. Open the floor to send {unsent === 1 ? "it" : "them"} first. If you sign out now, {unsent === 1 ? "it stays" : "they stay"} on this phone until you sign in here again.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/floor" className="btn-secondary">
            Open the floor
          </Link>
          <button type="button" disabled={busy} className="btn-ghost" onClick={() => void leave()}>
            {busy ? "Signing out…" : "Sign out anyway"}
          </button>
        </div>
      </div>
    );
  return (
    <button
      type="button"
      disabled={busy}
      className="btn-secondary"
      onClick={async () => {
        const n = await unsentFor(userId);
        if (n) setUnsent(n);
        else await leave();
      }}
    >
      {busy ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function DeleteAccountForm({ paying }: { paying: boolean }) {
  const [state, action, pending] = useActionState(deleteAccountAction, null);
  return (
    <form
      action={action}
      className="space-y-3"
      onSubmit={(e) => {
        if (String(new FormData(e.currentTarget).get("confirm")).trim().toLowerCase() === "delete") void wipeDevice();
      }}
    >
      <p className="text-sm text-ink-2">
        This removes your account and everything in it. {paying ? "Your subscription is cancelled at once. " : ""}It can&apos;t be undone.
      </p>
      <label htmlFor="confirm" className="block text-sm font-medium">
        Type <span className="font-mono">delete</span> to confirm
      </label>
      <div className="flex gap-2">
        <input id="confirm" name="confirm" autoComplete="off" className="field max-w-48" />
        <button type="submit" disabled={pending} className="btn-danger shrink-0">
          {pending ? "Deleting…" : "Delete account"}
        </button>
      </div>
      <Message state={state} />
    </form>
  );
}
