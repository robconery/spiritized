"use client";

import { useActionState, useState } from "react";
import { createKeyAction } from "@/app/app/actions";
import { Submit } from "./action-form";

/** Makes a key and shows it once, with the commands to connect Claude. */
export function NewKey({ mcpUrl, appName }: { mcpUrl: string; appName: string }) {
  const [state, run] = useActionState(createKeyAction, null);
  const [copied, setCopied] = useState("");
  const key = state?.key;
  const slug = appName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const cli = key ? `claude mcp add --transport http ${slug} ${mcpUrl} --header "Authorization: Bearer ${key}"` : "";
  const json = key ? JSON.stringify({ mcpServers: { [slug]: { type: "http", url: mcpUrl, headers: { Authorization: `Bearer ${key}` } } } }, null, 2) : "";
  const copy = (what: string, text: string) => void navigator.clipboard.writeText(text).then(() => setCopied(what));

  return (
    <div>
      <form action={run} className="flex flex-wrap items-end gap-3">
        <label className="block min-w-56 flex-1">
          <span className="mb-1.5 block text-[13px] font-medium text-ink-2">Name it after where you'll use it</span>
          <input name="name" required placeholder="Claude on my laptop" className="field" autoComplete="off" />
        </label>
        <Submit pendingText="Making…">Make a key</Submit>
      </form>
      {state && !state.ok && (
        <p role="alert" className="mt-3 rounded-lg bg-bad/10 px-3 py-2 text-sm text-bad">
          {state.message}
        </p>
      )}
      {key && (
        <div className="mt-5 space-y-4 rounded-[12px] bg-char p-5 text-[#f4efe6]">
          <p role="status" className="text-sm text-[#cfe3b4]">{state.message}</p>
          <Block label="Your key" text={key} onCopy={() => copy("key", key)} copied={copied === "key"} />
          <Block label="Claude Code: run this once" text={cli} onCopy={() => copy("cli", cli)} copied={copied === "cli"} />
          <Block label="Claude Desktop, Cursor and other clients: add to the MCP config" text={json} onCopy={() => copy("json", json)} copied={copied === "json"} />
        </div>
      )}
    </div>
  );
}

function Block({ label, text, onCopy, copied }: { label: string; text: string; onCopy: () => void; copied: boolean }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <span className="text-xs font-medium tracking-[0.06em] text-[#cbbfae] uppercase">{label}</span>
        <button type="button" onClick={onCopy} className="min-h-9 rounded-md px-2.5 text-xs font-medium text-[#f4efe6] hover:bg-white/10">
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="num overflow-x-auto rounded-lg bg-black/30 p-3 text-[12px] leading-relaxed whitespace-pre-wrap break-all">{text}</pre>
    </div>
  );
}
