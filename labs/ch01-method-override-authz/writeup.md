# Change the HTTP verb, do the rules follow?

## Root Cause & Classification

- **CWE:** CWE-863 (Incorrect Authorization)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Authorization inspects the wire method while the handler runs the overridden method.

## Verification Walkthrough

1. Confirm `DELETE` returns 403.
2. Send `POST` with `X-HTTP-Method-Override: DELETE`.
3. Read the receipt.

## Vulnerable Pattern

```ts
if (req.method === 'DELETE') requireAdmin();
run(req.headers['x-http-method-override'] ?? req.method);
```

## Fixed Implementation

```ts
const action = effectiveMethod(req);
if (action === 'DELETE') requireAdmin();
run(action);
```

## Remediation Checklist

- Disable method override unless needed.
- Authorize the action, not the transport method.
