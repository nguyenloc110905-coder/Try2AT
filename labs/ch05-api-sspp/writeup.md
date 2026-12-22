# Where does your parameter travel next?

## Root Cause & Classification

- **CWE:** CWE-235 (Server-Side Parameter Pollution)
- **OWASP Reference:** OWASP A05:2025 Injection

Unencoded input can add and remove parameters of the internal request.

## Verification Walkthrough

1. Read the upstream query in an error.
2. Inject `&fields=…#` URL-encoded.
3. List the fields and ask for the code.

## Vulnerable Pattern

```ts
fetch('http://users.internal/v1?name=' + name + '&fields=display');
```

## Fixed Implementation

```ts
url.searchParams.set('name', name);
```

## Remediation Checklist

- Encode every value.
- Restrict fields on the internal service too.
