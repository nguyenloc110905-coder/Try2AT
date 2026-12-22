import type { InputHTMLAttributes } from 'react';
import FieldBadge from './FieldBadge';

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
  error?: string;
}

/** Ô nhập một dòng: có nhãn, chú thích, thông báo lỗi và trạng thái vô hiệu. */
export default function TextInput({
  id,
  label,
  hint,
  error,
  disabled,
  className = '',
  ...rest
}: TextInputProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const describedBy = [hintId, errId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <label htmlFor={id} className="field-label">
        {label} <FieldBadge required={rest.required} />
      </label>
      <input
        id={id}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {hint && (
        <p id={hintId} className="muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errId} className="form-err" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
