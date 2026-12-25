export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse">
      <div className="h-9 w-48 rounded-lg bg-sunk-2" />
      <div className="mt-3 h-4 w-full max-w-md rounded bg-sunk" />
      <div className="mt-7 h-40 rounded-[18px] bg-sunk" />
      <div className="mt-4 h-40 rounded-[18px] bg-sunk" />
    </div>
  );
}
