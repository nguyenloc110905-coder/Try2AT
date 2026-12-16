import type { SelectHTMLAttributes } from 'react';
import FieldBadge from './FieldBadge';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  options: ReadonlyArray<SelectOption>;
  error?: string;
}

/** Component chọn một trong nhiều lựa chọn, đồng bộ nhãn và trạng thái lỗi. */
export default function Select({
  id,
  label,
  options,
  error,
  className = '',
  ...rest
}: SelectProps) {
  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={id} className="field-label">
        {label} <FieldBadge required={rest.required} />
      </label>
      <select id={id} aria-invalid={error ? true : undefined} {...rest}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="form-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
