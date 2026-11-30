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
      <path d="M32 40l2.2 5.8L40 48l-5.8 2.2L32 56l-2.2-5.8L24 48l5.800-2.2Z" fill="#FFF3E2" opacity="0.9" />
    </svg>
  );
}
