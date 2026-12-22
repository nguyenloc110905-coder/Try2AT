# Where did that postMessage come from?

## Root Cause & Classification

- **CWE:** CWE-346 (Origin Validation Error)
- **OWASP Reference:** OWASP A05:2025 Injection

Any origin can send the message and the content becomes markup.

## Verification Walkthrough

1. Read the handler.
2. Frame the dashboard from your page.
3. Post a theme message with an image error handler.

## Vulnerable Pattern

```ts
addEventListener('message', (e) => (banner.innerHTML = e.data.banner));
```

## Fixed Implementation

```ts
addEventListener('message', (e) => {
  if (e.origin !== PARTNER) return;
  banner.textContent = e.data.banner;
});
```

## Remediation Checklist

- Verify event.origin exactly.
- Never turn message data into markup.
