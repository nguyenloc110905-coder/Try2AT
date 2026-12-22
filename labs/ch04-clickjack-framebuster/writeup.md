# Can a script stop its page being framed?

## Root Cause & Classification

- **CWE:** CWE-1021 (Improper Restriction of Rendered UI Layers or Frames)
- **OWASP Reference:** OWASP A02:2025 Security Misconfiguration

The frame-buster depends on top navigation, which the parent page controls through the sandbox attribute.

## Verification Walkthrough

1. Find the buster and the script that completes the form.
2. Frame the page with `sandbox="allow-forms allow-scripts"`.
3. Align the button under the click point and deliver.

## Vulnerable Pattern

```ts
<script>if (top !== self) top.location = self.location.href;</script>
```

## Fixed Implementation

```ts
Content-Security-Policy: frame-ancestors 'none'
```

## Remediation Checklist

- Use response headers, never scripts, to control framing.
