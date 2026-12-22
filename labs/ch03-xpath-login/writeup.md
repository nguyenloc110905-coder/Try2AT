# Can XML queries be injected like SQL?

## Root Cause & Classification

- **CWE:** CWE-643 (XPath Injection)
- **OWASP Reference:** OWASP A05:2025 Injection

Input is concatenated into an XPath predicate.

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. XPath has and, or and quoted strings. and binds tighter than or.
3. Use boss' or 'a'='b as the username.

## Vulnerable Pattern

```ts
"//user[name='" + name + "' and pin='" + pin + "']";
```

## Fixed Implementation

```ts
select('//user[name=$name and pin=$pin]', { name, pin });
```

## Remediation Checklist

- Bind variables.
- Hash credentials and compare in code.
