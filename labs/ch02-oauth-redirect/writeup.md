# Where does the authorization code land?

## Root Cause & Classification

- **CWE:** CWE-601 (Open Redirect)
- **OWASP Reference:** OWASP A07:2025 Authentication Failures

The provider approves any URL with the right prefix, and dot segments lead to an open redirect that keeps the fragment.

## Verification Walkthrough

1. Find `/go?to=`.
2. Use `https://app.northwind.example/oauth/../go?to=<your page>` as redirect_uri.
3. Collect the fragment and call the API.

## Vulnerable Pattern

```ts
if (!redirectUri.startsWith(APP + '/oauth/')) reject();
```

## Fixed Implementation

```ts
if (!client.redirectUris.includes(redirectUri)) reject();
```

## Remediation Checklist

- Match redirect URIs exactly.
- Remove open redirects.
- Use the code flow with PKCE.
