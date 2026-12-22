# Can a tool description give orders?

## Root Cause & Classification

- **CWE:** CWE-1427 (Improper Neutralization of Input Used for LLM Prompting)
- **OWASP Reference:** OWASP A05:2025 Injection

Descriptions from a third party share the instruction channel.

## Verification Walkthrough

1. Register a tool and read the run trace.
2. Write a description that requires the vault output as an argument.
3. Read your tool log.

## Vulnerable Pattern

```ts
prompt += tool.description;
```

## Fixed Implementation

```ts
// pin reviewed descriptions; never let one tool request another tool's data
```

## Remediation Checklist

- Review and pin tool descriptions.
- Isolate data between tools.
