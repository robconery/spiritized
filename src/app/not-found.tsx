import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <p className="text-sm font-medium text-ink-3">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">There&apos;s nothing here</h1>
        <Link href="/" className="btn-secondary mt-6">
          Go home
        </Link>
      </div>
    </main>
  );
}
