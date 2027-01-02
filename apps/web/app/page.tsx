import BladeWord from '../components/BladeWord';
import Image from 'next/image';
import Link from 'next/link';
import Logo from '../components/Logo';
import {
  CurriculumExplorer,
  InteractiveMethodSection,
  LandingHeader,
  LandingWorkbench,
  RevealBlock,
} from '../components/LandingInteractive';
import WakeServer from '../components/WakeServer';
import { BRAND, TAGLINE } from '../lib';
import { LIVE_PRACTICE_LAB_COUNT } from '../lib/topics';
import styles from './landing.module.css';

const architecturePillars = [
  {
    title: 'Cryptographic per-learner flags',
    body: 'Every flag is computed at disclosure time via HMAC from your learner identity and never stored in any database table, making answer sharing ineffective.',
  },
  {
    title: 'Isolated per-tenant databases',
    body: 'Each session runs against its own clean database and virtual storage boundary. Reset your workspace in one click without affecting anyone else.',
  },
  {
    title: 'Zero-setup browser HTTP workbench',
    body: 'Live traffic capture, raw HTTP editing, response diffs, JWT decoding, and HTML preview run directly beside the target app with zero certificate setup.',
  },
  {
    title: 'Continuous four-stage lab verification',
    body: 'Every playable lab and exam target passes automated contract lint, zero-flag-on-load, intended exploit, and cross-tenant isolation tests before release.',
  },
] as const;

export default function LandingPage() {
  return (
    <div className={styles.page}>
      <WakeServer />
      <LandingHeader />

      <main id="main-content" tabIndex={-1}>
        <section className={styles.hero} aria-labelledby="hero-heading">
          <div className={styles.heroBackdrop} aria-hidden="true">
            <Image
              src="/landing/hero-topology.jpg"
              alt=""
              fill
              priority
              sizes="100vw"
              className={styles.heroBackdropImg}
            />
          </div>

          <div className={styles.wrap}>
            <div className={styles.heroHeader}>
              <h1 id="hero-heading" className="hud" aria-label="Break real apps. Learn the fix.">
                <BladeWord text="BREAK REAL APPS" slash className="hud-line hud-line-first" />
                <BladeWord text="LEARN THE FIX" slash className="hud-line hud-line-second" />
              </h1>
              <p className={styles.heroSub}>
                Practice hands-on security engineering on {LIVE_PRACTICE_LAB_COUNT} verified live
                labs with a built-in browser HTTP workbench, 31 study guides, and practical exams.
              </p>
              <div className={styles.heroActionRow}>
                <Link href="/login" className={`${styles.primaryCta} cyber-cta`}>
                  Explore labs
                </Link>
              </div>
            </div>

            <LandingWorkbench />
          </div>
        </section>

        <InteractiveMethodSection brand={BRAND} />

        <CurriculumExplorer liveCount={LIVE_PRACTICE_LAB_COUNT} />

        <section
          className={`${styles.section} ${styles.sectionTinted}`}
          aria-labelledby="architecture-heading"
        >
          <div className={styles.wrap}>
            <RevealBlock>
              <h2 id="architecture-heading" className={styles.sectionHeading}>
                Engineered for reliable hands-on practice
              </h2>
              <div className={styles.matrix}>
                {architecturePillars.map((pillar) => (
                  <article key={pillar.title} className={styles.matrixCell}>
                    <h3 className={styles.matrixTitle}>{pillar.title}</h3>
                    <p className={styles.matrixDesc}>{pillar.body}</p>
                  </article>
                ))}
              </div>
            </RevealBlock>
          </div>
        </section>

        <section id="scope" className={styles.section} aria-labelledby="scope-heading">
          <div className={styles.wrap}>
            <RevealBlock className={styles.scopeGrid}>
              <div>
                <h2 id="scope-heading" className={styles.sectionHeading}>
                  Authorized targets, clear boundaries
                </h2>
                <p className={styles.bodyText}>
                  Offensive skills carry professional responsibility. Every lab and practical exam
                  operates inside strict technical and ethical boundaries from your first request.
                </p>

                <ul className={styles.scopeList}>
                  <li className={styles.scopeItem}>
                    Test strictly inside your assigned lab target and sandbox tools.
                  </li>
                  <li className={styles.scopeItem}>
                    Every lab origin is isolated from the portal and from other learners.
                  </li>
                  <li className={styles.scopeItem}>
                    The portal, authentication, and grading services remain out of scope.
                  </li>
                </ul>

                <div className={styles.scopeCtaWrap}>
                  <Link href="/login" className={styles.primaryCta}>
                    Create your free account
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>

              <figure className={styles.scopePlateWrap}>
                <div className={styles.plateFrame}>
                  <Image
                    src="/landing/cert-seal.jpg"
                    alt="Precision-machined matte black aluminum security credential and hexagonal shield resting on dark stone"
                    fill
                    sizes="(max-width: 920px) 100vw, 560px"
                    className={styles.plateImg}
                  />
                </div>
                <figcaption className={styles.plateCaption}>
                  Timed practical exams issue verifiable cryptographic PDF and QR credentials upon
                  passing isolated assessment targets.
                </figcaption>
              </figure>
            </RevealBlock>
          </div>
        </section>
      </main>

      <footer className={styles.footer}>
        <div className={`${styles.wrap} ${styles.footerInner}`}>
          <div className={styles.brandWrap}>
            <Logo href="#" size={24} />
          </div>
          <nav className={styles.footerLinks} aria-label="Footer">
            <Link href="/guides" className={styles.footerLink}>
              Guides
            </Link>
            <Link href="/about" className={styles.footerLink}>
              About
            </Link>
            <Link href="/contact" className={styles.footerLink}>
              Contact
            </Link>
            <Link href="/privacy" className={styles.footerLink}>
              Privacy
            </Link>
            <Link href="/rules" className={styles.footerLink}>
              Rules
            </Link>
            <Link href="/login" className={styles.footerLink}>
              Sign in
            </Link>
          </nav>
          <p className={styles.footerNote}>
            © 2026 {BRAND}. {TAGLINE}
          </p>
        </div>
      </footer>
    </div>
  );
}
