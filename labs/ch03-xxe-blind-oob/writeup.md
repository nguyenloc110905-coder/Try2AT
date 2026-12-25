# If the server says nothing, how does data leave?

## Root Cause & Classification

- **CWE:** CWE-611 (XML External Entity Reference)
- **OWASP Reference:** OWASP A05:2025 Injection

External DTDs let file content become part of an outgoing request.

## Verification Walkthrough

1. Confirm the callback.
2. Define file, wrapper and send entities in the DTD.
3. Point the send entity at your Echo address and read the request there.

## Vulnerable Pattern

```ts
parser({ loadExternalDtd: true });
```

## Fixed Implementation

```ts
parser({ loadExternalDtd: false, noNetwork: true });
```

## Remediation Checklist

- Disable external DTDs and network access.
