import type { InputHTMLAttributes, ReactNode } from "react";
interface Props
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "id" | "placeholder"> {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  endAdornment?: ReactNode;
}
export function TextField({
  id,
  label,
  error,
  hint,
  endAdornment,
  className = "",
  ...props
}: Props) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div
      className={`ui-field ${error ? "ui-field--error" : ""} ${className}`.trim()}
    >
      <div className="ui-field__control">
        <input
          id={id}
          className="ui-field__input"
          placeholder=" "
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          {...props}
        />
        <label className="ui-field__label" htmlFor={id}>
          {label}
        </label>
        {endAdornment && (
          <span className="ui-field__adornment">{endAdornment}</span>
        )}
      </div>
      {error && (
        <small className="ui-field__message" id={`${id}-error`}>
          {error}
        </small>
      )}
      {hint && !error && (
        <small className="ui-field__hint" id={`${id}-hint`}>
          {hint}
        </small>
      )}
    </div>
  );
}
