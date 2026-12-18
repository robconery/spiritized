/** A glass gauge with spirit in it: the fill level, drawn as liquid with a moving meniscus. */
export function Vessel({ fill, className = "h-14 w-3.5", tone = "light" }: { fill: number; className?: string; tone?: "light" | "dark" }) {
  const pct = Math.max(0, Math.min(1, fill)) * 100;
  return (
    <span
      aria-hidden
      className={`relative inline-block shrink-0 overflow-hidden rounded-full ${tone === "dark" ? "bg-white/10 ring-1 ring-white/15" : "bg-sunk ring-1 ring-line-2"} shadow-[inset_0_1px_2px_rgba(0,0,0,0.12)] ${className}`}
    >
      <span className="liquid" style={{ ["--fill" as string]: `${pct}%` }} />
      <span className="absolute inset-y-1 left-[22%] w-[18%] rounded-full bg-white/45" />
    </span>
  );
}
