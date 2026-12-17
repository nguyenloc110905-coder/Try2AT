VoltTech Electronics protects its customer **Account Vault** with a two-step verification workflow.

When you sign in with your primary credentials (`alice` / `alice123`), VoltTech emails a 6-digit verification code to your sandbox **Webmail Client** and redirects you to the verification screen (`/mfa-verify`).

Audit how the server tracks partial authentication state between the primary sign-in step and `/account/vault`, verify whether the vault route enforces completion of the second verification step, and retrieve your tenant flag.

**Credentials:** `alice` / `alice123`

**Scope:** Test only inside your assigned VoltTech lab tab.
