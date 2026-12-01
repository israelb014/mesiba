import type { SVGProps } from 'react';

type P = SVGProps<SVGSVGElement> & { size?: number };

function Base({ size = 24, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const GearIcon = (p: P) => (
  <Base {...p}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 13.5a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.04 1.56V19.6a2 2 0 1 1-4 0v-.09a1.7 1.7 0 0 0-1.11-1.56 1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.7 1.7 0 0 0 .34-1.87 1.7 1.7 0 0 0-1.56-1.04H2.4a2 2 0 1 1 0-4h.09a1.7 1.7 0 0 0 1.56-1.11 1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.7 1.7 0 0 0 1.87.34h.08a1.7 1.7 0 0 0 1.04-1.56V2.4a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1.04 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.7 1.7 0 0 0-.34 1.87v.08a1.7 1.7 0 0 0 1.56 1.04h.09a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.56 1.04Z" />
  </Base>
);
export const BackIcon = (p: P) => (
  <Base {...p}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </Base>
);
export const CloseIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Base>
);
export const PlusIcon = (p: P) => (
  <Base strokeWidth={2.6} {...p}>
    <path d="M12 5v14M5 12h14" />
  </Base>
);
export const MinusIcon = (p: P) => (
  <Base strokeWidth={2.6} {...p}>
    <path d="M5 12h14" />
  </Base>
);
export const PencilIcon = (p: P) => (
  <Base {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3ZM14.5 7.5l3 3" />
  </Base>
);
export const TrashIcon = (p: P) => (
  <Base {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </Base>
);
export const BellIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9ZM10 20a2.2 2.2 0 0 0 4 0" />
  </Base>
);
export const BatteryIcon = (p: P) => (
  <Base {...p}>
    <rect x="3" y="8" width="16" height="9" rx="2.5" />
    <path d="M22 11v3M11.5 10l-2 2.5h3l-2 2.5" />
  </Base>
);
export const DownloadIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
  </Base>
);
export const ChevronIcon = (p: P) => (
  <Base {...p}>
    <path d="M14 6l-6 6 6 6" />
  </Base>
);
export const CheckIcon = (p: P) => (
  <Base strokeWidth={2.6} {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Base>
);

/** כדור דיסקו מינימלי */
export function DiscoIcon({ size = 96 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden="true">
      <defs>
        <linearGradient id="disco-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#FF4D8D" />
          <stop offset="1" stopColor="#FF9A3D" />
        </linearGradient>
        <clipPath id="disco-c">
          <circle cx="48" cy="54" r="30" />
        </clipPath>
      </defs>
      <path d="M48 6v18" stroke="#F5C56B" strokeWidth="3" strokeLinecap="round" />
      <circle cx="48" cy="54" r="30" fill="url(#disco-g)" />
      <g clipPath="url(#disco-c)" stroke="#1A0F1F" strokeOpacity="0.55" strokeWidth="2.2" fill="none">
        <path d="M18 44h60M18 64h60" />
        <ellipse cx="48" cy="54" rx="12" ry="30" />
        <ellipse cx="48" cy="54" rx="24" ry="30" />
      </g>
      <path d="M32 40l2.2 5.8L40 48l-5.8 2.2L32 56l-2.2-5.8L24 48l5.8-2.2Z" fill="#FFF3E2" opacity="0.9" />
    </svg>
  );
}

export const DropIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 3.2c3 3.6 6 6.9 6 10.3a6 6 0 0 1-12 0c0-3.4 3-6.7 6-10.3Z" />
  </Base>
);
export const BottleIcon = (p: P) => (
  <Base {...p}>
    <path d="M10 2.5h4v3l1.6 2.3c.6.8.9 1.8.9 2.8V19a2.5 2.5 0 0 1-2.5 2.5h-4A2.5 2.5 0 0 1 7.5 19v-8.4c0-1 .3-2 .9-2.8L10 5.5v-3Z" />
    <path d="M7.5 13h9" />
  </Base>
);
export const CupIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 4h12l-1.4 15a2 2 0 0 1-2 1.8H9.4a2 2 0 0 1-2-1.8L6 4Z" />
    <path d="M6.7 10h10.6" />
  </Base>
);
export const ForkIcon = (p: P) => (
  <Base {...p}>
    <path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21V3c-2 1.5-3 4-3 7 0 1.7 1 3 3 3" />
  </Base>
);
export const HeartIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 20.5s-7.5-4.4-7.5-10.2A4.3 4.3 0 0 1 12 7.7a4.3 4.3 0 0 1 7.5 2.6c0 5.8-7.5 10.2-7.5 10.2Z" />
  </Base>
);
export const MedalIcon = (p: P) => (
  <Base {...p}>
    <circle cx="12" cy="14.5" r="5.5" />
    <path d="M8.5 10 6 3h4l2 4 2-4h4l-2.5 7M12 12.3l.9 1.8 2 .3-1.4 1.4.3 2-1.8-.9-1.8.9.3-2-1.4-1.4 2-.3.9-1.8Z" />
  </Base>
);
export const BarsIcon = (p: P) => (
  <Base {...p}>
    <path d="M5 20V11M12 20V4M19 20v-6" />
  </Base>
);
export const ShareIcon = (p: P) => (
  <Base {...p}>
    <circle cx="18" cy="5.5" r="2.5" />
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="18.5" r="2.5" />
    <path d="m8.2 10.8 7.6-4.1M8.2 13.2l7.6 4.1" />
  </Base>
);
export const SearchIcon = (p: P) => (
  <Base {...p}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.3-4.3" />
  </Base>
);
export const ScanIcon = (p: P) => (
  <Base {...p}>
    <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M8 8.5v7M11 8.5v7M14 8.5v7M16.5 8.5v7" />
  </Base>
);
export const StarIcon = (p: P) => (
  <Base {...p}>
    <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9L12 3.5Z" />
  </Base>
);
export const NeedleIcon = (p: P) => (
  <Base {...p}>
    <path d="m17 3 4 4M19 5l-3 3M8.5 8.5l7 7M14.5 6.5l3 3-8.5 8.5H6v-3l8.5-8.5ZM6 18l-3 3M11 10l1.5 1.5M9 12l1.5 1.5" />
  </Base>
);
export const ScaleIcon = (p: P) => (
  <Base {...p}>
    <rect x="3.5" y="4" width="17" height="16" rx="4" />
    <path d="M8 9.5a5.7 5.7 0 0 1 8 0M12 12l1.8-2.8" />
  </Base>
);
export const ShieldIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 3 5 5.8v5.7c0 4.3 2.9 7.7 7 9.5 4.1-1.8 7-5.2 7-9.5V5.8L12 3Z" />
    <path d="m9 12 2.2 2.2L15.2 10" />
  </Base>
);
export const FlagIcon = (p: P) => (
  <Base {...p}>
    <path d="M6 21V4M6 4.5h11l-2 3.8 2 3.8H6" />
  </Base>
);
export const PenIcon = (p: P) => (
  <Base {...p}>
    <rect x="9" y="3" width="6" height="14" rx="2" />
    <path d="M12 17v4M9 7h6M10.5 21h3" />
  </Base>
);
export const LockIcon = (p: P) => (
  <Base {...p}>
    <rect x="5.5" y="10.5" width="13" height="9.5" rx="2.5" />
    <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
  </Base>
);
export const FlameIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 21a6 6 0 0 0 6-6c0-3.5-2.5-5.5-3.5-8.5-1 1.5-1.5 2.5-1.5 4-1.5-1-2.5-3.5-2-6.5C8 6.5 6 10 6 15a6 6 0 0 0 6 6Z" />
  </Base>
);
export const SmallDiscoIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 3v3" />
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M4.5 13.5h15M6 9.5h12M6 17.5h12M12 6c-2.5 2-2.5 13 0 15M12 6c2.5 2 2.5 13 0 15" />
  </Base>
);
export const PulseIcon = (p: P) => (
  <Base {...p}>
    <path d="M3 12.5h4l2-5 3.5 10 2.5-7 1.5 2H21" />
  </Base>
);
export const StepsIcon = (p: P) => (
  <Base {...p}>
    <path d="M8.5 3.5c1.7 0 2.8 1.8 2.8 4.3 0 2-.6 3.4-.6 5H6.2c0-1.6-.7-3-.7-5 0-2.5 1.3-4.3 3-4.3ZM6.2 15.5h4.5v1.5a2.2 2.2 0 0 1-4.5 0v-1.5ZM15.5 8c1.7 0 3 1.8 3 4.3 0 2-.7 3.4-.7 5h-4.5c0-1.6-.6-3-.6-5 0-2.5 1.1-4.3 2.8-4.3ZM13.3 20h4.5v.500a2.2 2.2 0 0 1-4.5 0V20Z" />
  </Base>
);
export const MoonIcon = (p: P) => (
  <Base {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </Base>
);
export const BoltIcon = (p: P) => (
  <Base {...p}>
    <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />
  </Base>
);
export const ExportIcon = (p: P) => (
  <Base {...p}>
    <path d="M12 15V4M8 8l4-4 4 4M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14" />
  </Base>
);
