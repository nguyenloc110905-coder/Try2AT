import Link from 'next/link';
import Logo from '../components/Logo';
import ThemeToggle from '../components/ThemeToggle';
import { BRAND, TAGLINE } from '../lib';
import { LIVE_PRACTICE_LAB_COUNT } from '../lib/topics';

const loop = [
  {
    v: 'Attack',
    t: 'Real vulnerable web apps',
    d: 'Every lab runs an isolated target with realistic data and a deliberate flaw. Reset your tenant in one click whenever you want a clean slate.',
  },
  {
    v: 'Understand',
    t: 'Why the flaw exists',
    d: 'Exploit the bug to see what trust boundary broke. Progressive hints unblock you without handing away the answer.',
  },
  {
    v: 'Defend',
    t: 'Fix the root cause',
    d: 'Once you submit the flag, the full writeup unlocks with exact remediation patterns and code examples.',
  },
];

const promises = [
  {
    t: 'Per-user dynamic flags',
    d: 'Flags are derived cryptographically from your user ID and never stored in any table. Sharing answers does not work.',
  },
  {
    t: 'Progressive hint ladder',
    d: 'Five levels from core principles to full solution. Stuck learners get structured nudges without spoilers.',
  },
  {
    t: 'Strict tenant isolation',
    d: 'Each user runs against an isolated database. Nobody can break your lab state, and you cannot affect anyone else.',
  },
  {
    t: 'Automated lab health checks',
    d: 'Every lab ships with intended-exploit and negative-boundary verification tests running continuously.',
  },
];

const topicHighlights = [
  [
    'Access control & IDOR',
    'Customer order IDOR, hidden admin console, unpublished draft filter scope, Chapter 1 Capstone',
  ],
  [
    'Business logic & Auth',
    'Client-supplied price trust, multi-step checkout bypass, omitted MFA vault verification',
  ],
  ['Files & Client-side', 'Virtual storage path traversal, credentialed CORS origin reflection'],
  [
    'Diagnostics & APIs',
    'Exposed runtime error diagnostics, undocumented admin routes via OpenAPI discovery',
  ],
] as const;

export default function LandingPage() {
  return (
    <>
      <header className="nav">
        <div className="wrap nav-in">
          <Logo href="#" />
          <nav aria-label="Primary">
            <a href="#approach">Approach</a>
            <a href="#topics">Topics</a>
            <a href="#safety">Scope</a>
            <ThemeToggle />
            <Link href="/login" className="btn btn-primary btn-sm">
              Start practicing
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content" tabIndex={-1}>
        <section className="hero">
          <div className="wrap hero-in">
            <div>
              <p className="eyebrow">Web Security Academy · Free hands-on labs</p>
              <h1>
                Break real apps.
                <br />
                <span className="grad">Master web defense.</span>
              </h1>
              <p className="lead">
                {BRAND} is an interactive web security academy featuring {LIVE_PRACTICE_LAB_COUNT}{' '}
                verified live labs and a 31-topic OWASP Top 10, WSTG, and API security curriculum.
                Practice on isolated targets from Apprentice to Expert.
              </p>
              <div className="cta">
                <Link href="/login" className="btn btn-primary">
                  Start for free
                </Link>
                <a href="#topics" className="btn btn-ghost">
                  Explore live catalog
                </a>
              </div>
              <ul className="facts" aria-label="Platform highlights">
                <li>
                  <strong>{LIVE_PRACTICE_LAB_COUNT}</strong> verified live labs
                </li>
                <li>
                  <strong>31</strong> study topics
                </li>
                <li>
                  <strong>100%</strong> isolated tenants
                </li>
              </ul>
            </div>
            <figure className="term" aria-label="Example HTTP request in a lab">
              <div className="term-bar" aria-hidden>
                <i />
                <i />
                <i />
                <span>http</span>
              </div>
              <pre>
                <code>
                  {`GET /api/orders/`}
                  <mark>{`8812`}</mark>
                  {` HTTP/1.1
Host: shop.labs.try2at.local
Cookie: sess=eyJ0ZW5hbnQi…

`}
                  <span className="dim">{`HTTP/1.1 `}</span>
                  <span className="ok">{`200 OK`}</span>
                  {`
{
  "id": 8812,
  "customer": "`}
                  <mark>{`Another user`}</mark>
                  {`",
  "note": "FLAG{••••••••••••••••••••}"
}`}
                </code>
              </pre>
              <figcaption>
                The server checked existence, not ownership. Can you spot why?
              </figcaption>
            </figure>
          </div>
        </section>

        <section id="approach" className="section" aria-labelledby="tl">
          <div className="wrap">
            <p className="eyebrow">Approach</p>
            <h2 id="tl" className="statement">
              Slides do not build security intuition. You only learn a flaw by exploiting it, then
              patching it.
            </h2>
            <ol className="loop">
              {loop.map((s, i) => (
                <li key={s.v}>
                  <span className="loop-n" aria-hidden>
                    {i + 1}
                  </span>
                  <h3>
                    <span className="verb">{s.v}.</span> {s.t}
                  </h3>
                  <p>{s.d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section alt" aria-labelledby="built">
          <div className="wrap">
            <h2 id="built">Built for real practice</h2>
            <div className="grid4">
              {promises.map((p) => (
                <article key={p.t} className="card">
                  <h3>{p.t}</h3>
                  <p>{p.d}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="topics" className="section" aria-labelledby="tp">
          <div className="wrap">
            <h2 id="tp">
              {LIVE_PRACTICE_LAB_COUNT} live playable labs &amp; 31 security study guides
            </h2>
            <p className="muted lead-sm">
              {LIVE_PRACTICE_LAB_COUNT} verified live labs spanning isolated storefront, bookstore,
              fashion, electronics, and marketplace targets alongside 31 structured OWASP Top 10,
              WSTG, and API Security study guides — plus Mystery Lab challenges for unguided recon.
            </p>
            <ul className="road">
              {topicHighlights.map(([cat, desc]) => (
                <li key={cat}>
                  <strong>{cat}</strong>
                  <span>{desc}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="safety" className="section alt" aria-labelledby="sf">
          <div className="wrap split">
            <div>
              <h2 id="sf">Responsible practice</h2>
              <p className="muted">
                Offensive skills carry responsibility. Every lab operates within strict boundaries:
              </p>
            </div>
            <ul className="checks">
              <li>Only test inside your assigned lab environment.</li>
              <li>Lab targets are isolated from the portal and from other learners.</li>
              <li>The portal itself is out of scope for exploitation.</li>
            </ul>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="wrap foot-in">
          <div className="foot-brand">
            <Logo size={24} />
            <p>{TAGLINE}</p>
          </div>
          <nav aria-label="Footer" className="foot-nav">
            <Link href="/privacy">Privacy</Link>
            <Link href="/rules">Rules</Link>
            <Link href="/login">Sign in</Link>
          </nav>
          <p className="foot-note">© 2026 {BRAND}. Practice responsibly on authorized targets.</p>
        </div>
      </footer>
    </>
  );
}
