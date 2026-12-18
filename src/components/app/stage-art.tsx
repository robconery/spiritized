import type { VesselKind } from "@/core/plant/model";

/** The illustration set in public/illustrations (192px and 640px WebP, transparent). */
export type Art = "mash-tun" | "fermenter" | "still" | "spirit-safe" | "barrel" | "bottle" | "steam-boiler";

/** The places a spirit passes through in the plant, in order, with the picture for each. */
export const STAGES = [
  { id: "ferment", label: "Ferment", art: "fermenter" },
  { id: "still", label: "Still", art: "still" },
  { id: "safe", label: "Safe", art: "spirit-safe" },
  { id: "barrel", label: "Barrel", art: "barrel" },
  { id: "bottle", label: "Bottle", art: "bottle" },
] as const satisfies readonly { id: string; label: string; art: Art }[];
export type Stage = (typeof STAGES)[number]["id"];

export const VESSEL_ART: Record<VesselKind, Art> = {
  fermenter: "fermenter",
  still: "still",
  receiver: "spirit-safe",
  feints: "spirit-safe",
  proofing: "spirit-safe",
};
export const VESSEL_STAGE: Record<VesselKind, Stage> = {
  fermenter: "ferment",
  still: "still",
  receiver: "safe",
  feints: "safe",
  proofing: "safe",
};

/**
 * One illustration. Decoration only: the kind and stage are always in text beside it.
 * `ground` picks the blend: on paper the white steel highlights take the ground colour (multiply);
 * on char they read as drawn.
 */
export function StageArt({
  art,
  size,
  ground = "paper",
  className = "",
  priority = false,
  fluid = false,
}: {
  art: Art;
  size: number;
  ground?: "paper" | "char";
  className?: string;
  priority?: boolean;
  /** Size comes from className (responsive); `size` then only picks the file and the intrinsic size. */
  fluid?: boolean;
}) {
  const big = size > 96;
  return (
    <img
      src={`/illustrations/${art}-${big ? 640 : 192}.webp`}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
      className={`pointer-events-none select-none object-contain object-bottom ${ground === "paper" ? "mix-blend-multiply" : ""} ${className}`}
      style={fluid ? undefined : { width: size, height: size }}
    />
  );
}

/** Where this vessel or barrel sits in the plant: its own place full size with an ink bar, the others small and grey. */
export function StageStrip({ current }: { current: Stage }) {
  return (
    <ol aria-label="Where it sits in the plant" className="flex items-end justify-between gap-1 sm:justify-start sm:gap-5">
      {STAGES.map((s) => {
        const here = s.id === current;
        return (
          <li key={s.id} aria-current={here ? "location" : undefined} className="flex w-14 flex-col items-center sm:w-16">
            <StageArt art={s.art} size={here ? 60 : 48} className={here ? "" : "opacity-25 grayscale"} />
            <span className={`mt-1.5 text-xs ${here ? "font-semibold text-ink" : "text-ink-4"}`}>{s.label}</span>
            <span aria-hidden className={`mt-1 h-0.5 w-5 rounded-full ${here ? "bg-ink" : "bg-transparent"}`} />
          </li>
        );
      })}
    </ol>
  );
}
