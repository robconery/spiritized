/** Line icons for the public pages, drawn on a 24px grid like the app's. Decorative: always aria-hidden. */
type IconProps = { className?: string; size?: number };

function Svg({ className, size = 16, children, stroke = 1.8 }: IconProps & { children: React.ReactNode; stroke?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      {children}
    </svg>
  );
}

/** The app mark: a ledger page with a copper dot. */
export function Mark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <clipPath id="pl-mark">
          <rect x="1" y="1" width="22" height="22" rx="6.5" />
        </clipPath>
      </defs>
      <g clipPath="url(#pl-mark)">
        <rect x="1" y="1" width="22" height="22" fill="#1b1410" />
        <path d="M1 14.2c3.2-1.6 6.4-1.6 9.6 0s6.4 1.6 9.6 0 2.8-.8 2.8-.8V23H1z" fill="#e9a43c" />
        <path d="M1 16.4c3.2-1.6 6.4-1.6 9.6 0s6.4 1.6 9.6 0 2.8-.8 2.8-.8V23H1z" fill="#c97c18" opacity=".55" />
      </g>
      <rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="none" stroke="#fff" strokeOpacity=".14" />
      <path d="M5.5 9.5h13" stroke="#fbefdc" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export const Still = (p: IconProps) => (
  <Svg {...p}>
    <path d="M6 21h8M7 21c-2-2-3-4-3-7a6 6 0 0 1 12 0c0 3-1 5-3 7" />
    <path d="M10 8V5a2 2 0 0 1 2-2h5l3 3v4" />
  </Svg>
);
export const Barrel = (p: IconProps) => (
  <Svg {...p}>
    <path d="M7 3h10c1.5 3 1.5 15 0 18H7C5.5 18 5.5 6 7 3z" />
    <path d="M5.8 8h12.4M5.8 16h12.4" />
  </Svg>
);
export const Bottle = (p: IconProps) => (
  <Svg {...p}>
    <path d="M10 2h4v4l2 3v12a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z" />
    <path d="M8 13h8" />
  </Svg>
);
export const Taxpaid = (p: IconProps) => (
  <Svg {...p}>
    <path d="M4 12h12M12 7l5 5-5 5" />
    <path d="M20 4v16" />
  </Svg>
);
export const Reconcile = (p: IconProps) => (
  <Svg {...p} stroke={2}>
    <path d="M4 8h13l-3-3M20 16H7l3 3" />
  </Svg>
);
export const Doc = (p: IconProps) => (
  <Svg {...p} stroke={2}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Svg>
);
export const Calendar = (p: IconProps) => (
  <Svg {...p} stroke={2}>
    <rect x="4" y="5" width="16" height="16" rx="2" />
    <path d="M4 10h16M9 3v4M15 3v4M9 15l2 2 4-4" />
  </Svg>
);
export const Lock = (p: IconProps) => (
  <Svg {...p}>
    <rect x="4" y="10" width="16" height="11" rx="2.5" />
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
  </Svg>
);
export const Check = (p: IconProps) => (
  <Svg {...p} stroke={3}>
    <path d="M5 12l5 5 9-10" />
  </Svg>
);
export const Chevron = (p: IconProps) => (
  <Svg {...p} stroke={2.4}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);
export const Arrow = (p: IconProps) => (
  <Svg {...p} stroke={2}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
);
export const Phone = (p: IconProps) => (
  <Svg {...p}>
    <rect x="6" y="2" width="12" height="20" rx="3" />
    <path d="M11 18h2" />
  </Svg>
);
export const Menu = (p: IconProps) => (
  <Svg {...p} stroke={2}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Svg>
);
