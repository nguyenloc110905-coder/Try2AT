export interface FieldBadgeProps {
  required?: boolean;
}

/** Chỉ báo nhất quán trường bắt buộc (*) hoặc (tuỳ chọn) trên mọi biểu mẫu. */
export default function FieldBadge({ required }: FieldBadgeProps) {
  return required ? (
    <span className="field-req" aria-label="bắt buộc">
      *
    </span>
  ) : (
    <span className="muted field-opt">(tuỳ chọn)</span>
  );
}
