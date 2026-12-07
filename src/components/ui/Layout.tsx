import type { CSSProperties, HTMLAttributes, ReactNode } from "react";

type Space = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
type Size = "narrow" | "content" | "wide" | "full";

type StackProps = HTMLAttributes<HTMLElement> & {
  as?: "div" | "header" | "section" | "footer";
  gap?: Space;
  horizontal?: boolean;
  children: ReactNode;
};

export function Stack({
  as: Element = "div",
  gap = 4,
  horizontal = false,
  className = "",
  style,
  children,
  ...props
}: StackProps) {
  return (
    <Element
      className={`u-stack ${horizontal ? "u-stack--horizontal" : ""} ${className}`.trim()}
      style={
        { ...style, "--stack-gap": `var(--space-${gap})` } as CSSProperties
      }
      {...props}
    >
      {children}
    </Element>
  );
}

export function Container({
  size = "content",
  gutter = 7,
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  size?: Size;
  gutter?: Space | 0;
  children: ReactNode;
}) {
  return (
    <div
      className={`u-container u-container--${size} ${className}`.trim()}
      style={
        {
          "--container-gutter": gutter === 0 ? "0px" : `var(--space-${gutter})`,
        } as CSSProperties
      }
      {...props}
    >
      {children}
    </div>
  );
}

export function Section({
  spacing = 9,
  className = "",
  children,
  ...props
}: HTMLAttributes<HTMLElement> & { spacing?: Space; children: ReactNode }) {
  return (
    <section
      className={`u-section ${className}`.trim()}
      style={{ "--section-space": `var(--space-${spacing})` } as CSSProperties}
      {...props}
    >
      {children}
    </section>
  );
}
