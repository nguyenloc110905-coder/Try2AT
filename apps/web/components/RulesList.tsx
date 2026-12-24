export const RULES_VERSION = '2026.1';

/** Nội dung nội quy, dùng chung cho trang /rules và hộp xác nhận tại chỗ. */
export default function RulesList() {
  return (
    <ul className="checks">
      <li>
        <strong>1. Authorized targets only:</strong> Only test inside the isolated lab origin opened
        by clicking <em>Access the lab</em>. Never probe, fuzz, or attack the academy portal,
        authentication endpoints, other learners&apos; instances, or third-party websites.
      </li>
      <li>
        <strong>2. No flag sharing or credential reuse:</strong> Every flag is uniquely derived for
        your account via HMAC. Submitting another learner&apos;s flag is logged for academic
        integrity review and will not grant credit.
      </li>
      <li>
        <strong>3. Respect lab resources and rate limits:</strong> Avoid automated brute-force
        flooding, denial-of-service payloads, or resource exhaustion against shared runtime
        infrastructure.
      </li>
      <li>
        <strong>4. Use progressive hints responsibly:</strong> Hints L0–L3 guide your analysis
        without spoiling the exploit; official writeups (L4) unlock after solving or 7 days. Do not
        publish spoilers for capstone exams.
      </li>
      <li>
        <strong>5. Academy Portal out-of-scope &amp; responsible disclosure:</strong> The Academy
        Portal (<code>/api/*</code>, authentication, admin console, orchestrator, and other
        learners&apos; instances) is strictly out of scope for offensive testing. If you discover an
        unintended platform bug, stop testing immediately and report it responsibly to your
        instructor or via <code>SECURITY.md</code>.
      </li>
      <li>
        <strong>6. Collaboration vs. answer sharing:</strong> Discussing general vulnerability
        concepts (L0/L1 level) and defensive fixes is encouraged. Sharing personal{' '}
        <code>FLAG&#123;...&#125;</code> tokens, account credentials, or copy-paste capstone
        exploits is prohibited.
      </li>
      <li>
        <strong>7. Auditability &amp; graduated human review:</strong> Your acceptance timestamp and
        version are recorded for course compliance and visible to instructors. Integrity signals are
        always reviewed by a human instructor before any graduated action (clarification,
        warning/reset, suspension, or removal).
      </li>
    </ul>
  );
}
