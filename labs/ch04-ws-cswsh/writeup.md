# Do WebSockets need CSRF protection?

## Root Cause & Classification

- **CWE:** CWE-1385 (Missing Origin Validation in WebSockets)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Cross-site pages can open an authenticated socket and read it.

## Verification Walkthrough

1. Replay the handshake with another Origin.
2. Write a page that opens the socket and forwards messages.
3. Deliver it and read the log.

## Vulnerable Pattern

```ts
server.on('upgrade', (req) => accept(sessionFrom(req.cookies)));
```

## Fixed Implementation

```ts
if (req.headers.origin !== APP_ORIGIN) return socket.destroy();
```

## Remediation Checklist

- Validate Origin on handshake.
- Use SameSite cookies or a one-time token.
