import { ONBOARDING_HINTS_COPY, type OnboardingHintsCopy } from '../lib/onboarding-hints-copy';

export interface OnboardingHintsCardProps {
  copy?: OnboardingHintsCopy;
  headingId?: string;
  className?: string;
  showNotes?: boolean;
}

/** UXP-007: Thẻ giải thích cơ chế gợi ý L0–L4 dùng trên màn hình chào hoặc trang hướng dẫn mở đầu. */
export default function OnboardingHintsCard({
  copy = ONBOARDING_HINTS_COPY,
  headingId = 'onboarding-hints-heading',
  className = '',
  showNotes = true,
}: OnboardingHintsCardProps) {
  const sectionClass = ['panel', className].filter(Boolean).join(' ');

  return (
    <section className={sectionClass} aria-labelledby={headingId}>
      <div className="stack">
        <div>
          <h2 id={headingId} className="h-panel">
            {copy.title}
          </h2>
          <p className="muted">{copy.intro}</p>
        </div>

        <ol className="ladder" aria-label={copy.title}>
          {copy.levels.map((item) => (
            <li key={item.level}>
              <span className="lv">{item.level}</span>
              <div>
                <strong>{item.title}</strong>
                <small>{item.summary}</small>
                <small>{item.unlockCondition}</small>
              </div>
            </li>
          ))}
        </ol>

        {showNotes && (
          <>
            <div>
              <p className="small muted">{copy.activityNote}</p>
              <p className="small muted">{copy.neutralTrackingNote}</p>
            </div>

            <div className="notice" role="note">
              <strong>{copy.capstoneNote.title}</strong>
              <p className="small muted">{copy.capstoneNote.body}</p>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
