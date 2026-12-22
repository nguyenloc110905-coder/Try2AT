# Can a port number break a link?

## Root Cause & Classification

- **CWE:** CWE-644 (Improper Neutralization of HTTP Headers)
- **OWASP Reference:** OWASP A05:2025 Injection

Only the hostname part is validated; the rest is markup-injected into the email.

## Verification Walkthrough

1. Read the HTML of your own email.
2. Break out after the colon and leave a new attribute open.
3. Read the captured password from the log.

## Vulnerable Pattern

```ts
if (host.split(':')[0] === ALLOWED) html = "<a href='https://" + host + "/login'>";
```

## Fixed Implementation

```ts
html = '<a href="' + config.publicUrl + '/login">'; // one-time links, never passwords
```

## Remediation Checklist

- Validate the full Host including port.
- Escape output.
- Never email passwords.
