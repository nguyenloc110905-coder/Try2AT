import { localText } from '../lib/admin-vi';

export interface FieldBadgeProps {
  required?: boolean;
}

/** Consistent required (*) or (optional) indicator for form fields. */
export default function FieldBadge({ required }: FieldBadgeProps) {
  return required ? (
    <span className="field-req" aria-label={localText('required')}>
      *
    </span>
  ) : (
    <span className="muted field-opt">{localText('(optional)')}</span>
  );
}
