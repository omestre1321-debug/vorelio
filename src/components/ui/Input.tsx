import { forwardRef, type InputHTMLAttributes } from "react";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className = "", invalid = false, ...props },
  ref,
) {
  return (
    <input
      {...props}
      ref={ref}
      className={`form-control form-input ${className}`.trim()}
      aria-invalid={invalid || props["aria-invalid"] || undefined}
    />
  );
});
