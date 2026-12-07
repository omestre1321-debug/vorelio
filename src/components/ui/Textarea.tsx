import { forwardRef, type TextareaHTMLAttributes } from "react";

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea({ className = "", invalid = false, ...props }, ref) {
    return (
      <textarea
        {...props}
        ref={ref}
        className={`form-control form-textarea ${className}`.trim()}
        aria-invalid={invalid || props["aria-invalid"] || undefined}
      />
    );
  },
);
