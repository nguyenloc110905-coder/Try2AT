'use client';
import PageTitle from '@/components/PageTitle';
import { useRouter } from 'next/navigation';
import { DEFAULT_FIRST_LAB_HREF, markWelcomeDismissed } from '@/lib/welcome';

export interface WelcomeScreenProps {
  firstLabHref?: string;
}

const HINT_LEVELS = [
  {
    level: 'L0–L1',
    title: 'Core concept & area to inspect',
    condition: 'Available immediately when you open a lab.',
  },
  {
    level: 'L2',
    title: 'Guiding question',
    condition: 'Unlocks after 30 active minutes or 5 wrong submissions.',
  },
  {
    level: 'L3',
    title: 'Technique name & external reference',
    condition: 'Unlocks after writing at least 3 lines about what you tried.',
  },
  {
    level: 'L4',
    title: 'Full solution writeup',
    condition: 'Unlocks automatically once you submit the correct flag.',
  },
] as const;

export default function WelcomeScreen({
  firstLabHref = DEFAULT_FIRST_LAB_HREF,
}: WelcomeScreenProps) {
  const router = useRouter();

  function handleStartFirstLab() {
    markWelcomeDismissed();
    router.push(firstLabHref);
  }

  function handleSkipToLabs() {
    markWelcomeDismissed();
    router.push('/labs');
  }

  return (
    <article className="welcome-page" aria-labelledby="welcome-title">
      <header className="welcome-head">
        <p className="eyebrow">Getting started · 1-minute read</p>
        <PageTitle id="welcome-title" className="h-page" text="Welcome to Try2AT" />
        <p className="muted welcome-lead">
          Practice web security on real isolated applications across 31 OWASP and CWE topics. Review
          the four essentials below or jump straight into all labs.
        </p>
      </header>

      <div className="welcome-grid">
        <section className="panel" aria-labelledby="welcome-how">
          <h2 id="welcome-how" className="h-panel">
            How labs work
          </h2>
          <ul className="checks">
            <li>Each lab launches in a separate origin with your own isolated database.</li>
            <li>Inspect HTTP traffic, exploit the single target flaw, and capture your flag.</li>
            <li>Submit the flag on the portal to record progress and unlock the full writeup.</li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="welcome-hints">
          <h2 id="welcome-hints" className="h-panel">
            Progressive hint ladder
          </h2>
          <ol className="ladder" aria-label="Hint levels">
            {HINT_LEVELS.map((item) => (
              <li key={item.level}>
                <span className="lv">{item.level}</span>
                <div>
                  <strong>{item.title}</strong>
                  <small>{item.condition}</small>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="panel" aria-labelledby="welcome-flag">
          <h2 id="welcome-flag" className="h-panel">
            Dynamic per-user flags
          </h2>
          <ul className="checks">
            <li>Flags are derived dynamically from your account ID and never stored statically.</li>
            <li>Every learner gets a unique flag for every lab.</li>
          </ul>
        </section>

        <section className="panel" aria-labelledby="welcome-scope">
          <h2 id="welcome-scope" className="h-panel">
            Testing scope
          </h2>
          <ul className="checks">
            <li>Only test vulnerabilities inside your assigned lab URL.</li>
            <li>The portal itself and shared infrastructure are out of scope.</li>
          </ul>
        </section>
      </div>

      <div className="panel welcome-actions">
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={handleStartFirstLab}>
            Start first lab
          </button>
          <button type="button" className="btn btn-ghost" onClick={handleSkipToLabs}>
            Skip to all labs
          </button>
        </div>
        <p className="muted small welcome-note">
          You can reopen this guide anytime from the Getting started link in the footer.
        </p>
      </div>
    </article>
  );
}
