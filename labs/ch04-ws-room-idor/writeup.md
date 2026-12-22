# Can you read a room you never joined?

## Root Cause & Classification

- **CWE:** CWE-639 (Authorization Bypass Through User-Controlled Key)
- **OWASP Reference:** OWASP A01:2025 Broken Access Control

Membership is enforced in one handler only.

## Verification Walkthrough

1. Note the finance room id.
2. Request its history.

## Vulnerable Pattern

```ts
case 'history': return messages(frame.room);
```

## Fixed Implementation

```ts
case 'history': assertMember(session, frame.room); return messages(frame.room);
```

## Remediation Checklist

- Authorise every frame type.
