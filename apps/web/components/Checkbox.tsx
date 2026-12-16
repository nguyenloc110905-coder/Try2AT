import type { InputHTMLAttributes } from 'react';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  id: string;
  label: string;
  mode?: 'checkbox' | 'radio';
}

/** Component ô đánh dấu (checkbox) và nút chọn (radio). */
export default function Checkbox({
  id,
  label,
  mode = 'checkbox',
  className = '',
  ...rest
}: CheckboxProps) {
  return (
    <label htmlFor={id} className={`check-field ${className}`.trim()}>
      <input id={id} type={mode} {...rest} />
      <span>{label}</span>
    </label>
  );
}
