import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";

export function Field({
  id,
  label,
  optional = false,
  help,
  error,
  children,
  className = "",
}: {
  id: string;
  label: string;
  optional?: boolean;
  help?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  const describedBy =
    [help ? `${id}-help` : "", error ? `${id}-error` : ""]
      .filter(Boolean)
      .join(" ") || undefined;
  const control = isValidElement(children)
    ? cloneElement(
        children as ReactElement<{
          invalid?: boolean;
          "aria-describedby"?: string;
        }>,
        {
          invalid: error ? true : undefined,
          "aria-describedby": describedBy,
        },
      )
    : children;
  return (
    <div
      className={`form-field ${error ? "form-field--error" : ""} ${className}`.trim()}
    >
      <div className="form-field__heading">
        <label className="form-field__label" htmlFor={id}>
          {label}
        </label>
        {optional && <span className="form-field__optional">Opcional</span>}
      </div>
      {control}
      {help && (
        <small className="form-field__help" id={`${id}-help`}>
          {help}
        </small>
      )}
      {error && (
        <small className="form-field__error" id={`${id}-error`} role="alert">
          {error}
        </small>
      )}
    </div>
  );
}
