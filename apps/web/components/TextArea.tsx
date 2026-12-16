'use client';
import { useEffect, useRef, type TextareaHTMLAttributes } from 'react';
import FieldBadge from './FieldBadge';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  value: string;
  maxLength?: number;
  error?: string;
}

/** Vùng văn bản nhiều dòng: tự giãn chiều cao theo nội dung và đếm ký tự. */
export default function TextArea({
  id,
  label,
  value,
  maxLength,
  error,
  className = '',
  ...rest
}: TextAreaProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={id} className="field-label">
        {label} <FieldBadge required={rest.required} />
      </label>
      <textarea
        ref={ref}
        id={id}
        value={value}
        maxLength={maxLength}
        aria-invalid={error ? true : undefined}
        {...rest}
      />
      <div className="field-meta">
        {error ? (
          <p className="form-err" role="alert">
            {error}
          </p>
        ) : (
          <span />
        )}
        <span className="muted">
          {value.length}
          {maxLength ? `/${maxLength}` : ''} ký tự
        </span>
      </div>
    </div>
  );
}
