import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  leading?: ReactNode;
  trailing?: ReactNode;
}
export function Button({
  variant = "primary",
  size = "md",
  leading,
  trailing,
  className = "",
  children,
  ...props
}: Props) {
  return (
    <button
      className={`ui-button ui-button--${variant} ui-button--${size} ${className}`.trim()}
      {...props}
    >
      {leading && <span className="ui-button__icon">{leading}</span>}
      <span className="ui-button__label">{children}</span>
      {trailing && <span className="ui-button__icon">{trailing}</span>}
    </button>
  );
}
