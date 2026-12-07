import type { HTMLAttributes, ReactNode } from "react";
type Tone = "accent" | "success" | "warning" | "danger" | "neutral";
export function Badge({
  tone = "neutral",
  icon,
  children,
  className = "",
  ...props
}: {
  tone?: Tone;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
} & HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`ui-badge ui-badge--${tone} ${className}`.trim()}
      {...props}
    >
      {icon && <span className="ui-badge__icon">{icon}</span>}
      {children}
    </span>
  );
}
