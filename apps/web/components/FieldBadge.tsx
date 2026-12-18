export interface FieldBadgeProps {
  required?: boolean;
}

/** Consistent required (*) or (optional) indicator for form fields. */
export default function FieldBadge({ required }: FieldBadgeProps) {
  return required ? (
    <span className="field-req" aria-label="required">
      *
    </span>
  ) : (
    <span className="muted field-opt">(optional)</span>
  );
}
