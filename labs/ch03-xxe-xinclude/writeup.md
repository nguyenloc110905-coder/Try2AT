# Is banning DOCTYPE enough?

## Root Cause & Classification

- **CWE:** CWE-611 (XML External Entity Reference)
- **OWASP Reference:** OWASP A05:2025 Injection

XInclude reads files without any DTD.

## Verification Walkthrough

1. Note the fragment is inside a server document.
2. Include the file as text with the XInclude namespace.

## Vulnerable Pattern

```ts
parser.parse(xml, { xinclude: true });
```

## Fixed Implementation

```ts
parser.parse(build({ item: escapeXml(item) }), { xinclude: false });
```

## Remediation Checklist

- Disable XInclude.
- Escape data placed into XML.
