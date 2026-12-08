import type { CSSProperties } from "react";

const MARK_PATH = "M6 10h4l11.4 22.6c1.1 2.2 4.1 2.2 5.2 0L38 10h4";

export function BrandSymbol({
  size = 48,
  className = "",
  decorative = true,
}: {
  size?: number;
  className?: string;
  decorative?: boolean;
}) {
  return (
    <svg
      className={`brand-symbol ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Vorelio"}
      aria-hidden={decorative ? "true" : undefined}
      style={{ color: "var(--accent)" } as CSSProperties}
    >
      <path d={MARK_PATH} stroke="currentColor" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function BrandLockup({
  className = "",
  decorative = false,
}: {
  className?: string;
  decorative?: boolean;
}) {
  return (
    <svg
      className={`brand-lockup-svg ${className}`.trim()}
      viewBox="0 0 168 48"
      fill="none"
      role={decorative ? undefined : "img"}
      aria-label={decorative ? undefined : "Vorelio"}
      aria-hidden={decorative ? "true" : undefined}
      style={{ color: "var(--text)" } as CSSProperties}
    >
      <path d={MARK_PATH} stroke="var(--accent)" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      <text
        x="56"
        y="31.5"
        fill="currentColor"
        fontFamily="Plus Jakarta Sans, Inter, Arial, sans-serif"
        fontSize="21"
        fontWeight="600"
        letterSpacing="-0.42"
      >
        Vorelio
      </text>
    </svg>
  );
}
