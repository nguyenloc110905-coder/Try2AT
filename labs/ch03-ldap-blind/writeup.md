# Can yes-or-no answers reveal a secret?

## Root Cause & Classification

- **CWE:** CWE-90 (LDAP Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

The lookup value can add conditions over attributes the page never shows.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. Close the current condition and start another on doorCode with a trailing wildcard. Learn one digit at a time.
3. Search for root)(doorCode=0* and so on, extending the prefix, then unlock.

## Vulnerable Pattern

```ts
'(&(objectClass=person)(cn=' + name + '))';
```

## Fixed Implementation

```ts
'(&(objectClass=person)(cn=' + escapeFilter(name) + '))';
```

## Remediation Checklist

- Escape filter values.
- Deny search rights on secret attributes.
