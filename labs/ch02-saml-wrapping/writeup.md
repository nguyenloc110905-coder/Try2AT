# A valid signature, but on which part?

## Root Cause & Classification

- **CWE:** CWE-347 (Improper Verification of Cryptographic Signature)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

Verification and consumption locate the assertion by different rules (XML signature wrapping).

## Verification Walkthrough

1. Use the example requests to learn the normal behaviour.
2. The signature is found by ID anywhere in the document. The user is read from the assertion directly under Response. The original can live somewhere else.
3. Make a new assertion with a different ID and Subject admin directly under Response, and nest the signed original inside it, for example in an Advice element.

## Vulnerable Pattern

```ts
verify(byId(signature.ref));
const user = response.child('Assertion').subject;
```

## Fixed Implementation

```ts
const signed = verify(byId(signature.ref));
const user = signed.subject;
```

## Remediation Checklist

- Return the verified element from the verifier and use only that.
- Validate the document against a strict schema.
