# Can an asterisk open a door?

## Root Cause & Classification

- **CWE:** CWE-90 (LDAP Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Filter metacharacters in the password are interpreted by the directory.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. One character matches any value of an attribute.
3. Sign in as admin with a password of a single asterisk.

## Vulnerable Pattern

```ts
'(&(uid=' + user + ')(userPassword=' + pass + '))';
```

## Fixed Implementation

```ts
const dn = find('(uid=' + escapeFilter(user) + ')');
directory.bind(dn, pass);
```

## Remediation Checklist

- Escape every filter value (RFC 4515).
- Check passwords with a bind, never with a search.
