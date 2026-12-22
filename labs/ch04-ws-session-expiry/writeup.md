# Offboarded, but still receiving?

## Root Cause & Classification

- **CWE:** CWE-613 (Insufficient Session Expiration)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Access is decided at subscribe time and revoked by string match.

## Verification Walkthrough

1. Subscribe using another capitalisation.
2. Offboard and rotate.
3. Poll the open connection.

## Vulnerable Pattern

```ts
subs.delete('ops'); // publish: s.toLowerCase() === 'ops'
```

## Fixed Implementation

```ts
publish: if (canRead(member.user, 'ops')) deliver(); // and close sockets on offboarding
```

## Remediation Checklist

- Re-check permission at delivery.
- Terminate connections when access changes.
- Canonicalise channel names.
