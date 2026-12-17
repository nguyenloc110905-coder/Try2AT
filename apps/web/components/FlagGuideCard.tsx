import Image from 'next/image';

export const FLAG_GUIDE_IMAGE_SRC = '/images/flag-submission-guide.svg';
export const FLAG_GUIDE_IMAGE_ALT =
  'Three-step diagram showing how to capture your personal FLAG string inside a lab, paste it into the Submit flag field on the portal, and unlock the official L4 solution writeup';
export const FLAG_GUIDE_EXAMPLE = 'FLAG{example-format-not-a-real-flag}';

export interface FlagGuideCardProps {
  className?: string;
}

/** UXP-009: Concise card explaining what a flag is and how flag submission works. */
export default function FlagGuideCard({ className = '' }: FlagGuideCardProps) {
  const cls = `panel ${className}`.trim();

  return (
    <section className={cls} aria-labelledby="flag-guide-heading">
      <h2 id="flag-guide-heading" className="h-panel">
        What is a flag and where to submit it
      </h2>
      <p className="muted">
        A flag is a string formatted as <code className="mono">FLAG&#123;...&#125;</code> that
        appears once you successfully exploit the target vulnerability inside your lab environment.
        Format example: <code className="mono">{FLAG_GUIDE_EXAMPLE}</code>.
      </p>
      <p className="muted">
        Paste the full string into the <strong>Submit flag</strong> input on the lab detail or
        workspace page and click <strong>Submit flag</strong>. Every learner receives a unique
        dynamically derived flag per lab, with up to 10 submissions per 5-minute window.
      </p>
      <figure style={{ margin: '14px 0 0' }}>
        <Image
          src={FLAG_GUIDE_IMAGE_SRC}
          alt={FLAG_GUIDE_IMAGE_ALT}
          width={1080}
          height={416}
          unoptimized
          style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12 }}
        />
      </figure>
    </section>
  );
}
