# Does banning script tags end XSS?

## Root Cause & Classification

- **CWE:** CWE-79 (Cross-site Scripting)
- **OWASP Reference:** OWASP A05:2025 Injection

The search term is written into HTML after removing script tags, so any other element with an event handler still executes.

## Verification Walkthrough

1. Search for `<b>test</b>` and see the markup survive.
2. Build an `img` element whose `onerror` sends `document.cookie` to the exploit server.
3. Send the link to the support agent and read the access log.

## Vulnerable Pattern

```ts
const term = q.replace(/<\/?script[^>]*>?/gi, '');
html('<h1>Results for ' + term + '</h1>');
```

## Fixed Implementation

```ts
html('<h1>Results for ' + escapeHtml(q) + '</h1>');
```

## Remediation Checklist

- Encode output for the context it lands in instead of filtering tags.
- Mark cookies HttpOnly.
- Add a Content-Security-Policy as a second layer.
