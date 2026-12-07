import { ChevronDown } from "lucide-react";
import type { ReactNode, SelectHTMLAttributes } from "react";

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children"> {
  options: SelectOption[];
  leading?: ReactNode;
  invalid?: boolean;
}

export function Select({
  options,
  leading,
  invalid = false,
  className = "",
  ...props
}: SelectProps) {
  return (
    <span
      className={`form-select-wrap ${leading ? "form-select-wrap--leading" : ""} ${className}`.trim()}
    >
      {leading && (
        <span className="form-select__leading" aria-hidden="true">
          {leading}
        </span>
      )}
      <select
        {...props}
        className="form-control form-select"
        aria-invalid={invalid || props["aria-invalid"] || undefined}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDown
        className="form-select__chevron"
        size={16}
        aria-hidden="true"
      />
    </span>
  );
}
