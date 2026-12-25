"use client";

export default function ConnectionsError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card max-w-xl p-6">
      <h1 className="font-serif text-2xl font-semibold">This page didn&apos;t load</h1>
      <p className="mt-2 text-sm text-ink-2">Nothing was lost. Sales and entries keep syncing in the background.</p>
      <button type="button" onClick={reset} className="btn-primary mt-5">
        Load it again
      </button>
    </div>
  );
}
