# GraphQL Alias Batching Rate-Limit Bypass

## Root Cause & Classification

- **CWE:** CWE-770 (Allocation of Resources Without Limits or Throttling) / CWE-799 (Improper Control of Interaction Frequency)
- **OWASP Reference:** OWASP API Security Top 10 — API4:2023 Unrestricted Resource Consumption

MiniMart's Loyalty GraphQL endpoint `POST /api/graphql` enforces `MAX_HTTP_PROMO_REQUESTS = 3` by incrementing `promo_http_calls` once per HTTP request. However, the GraphQL parser permits an unbounded number of aliased `checkPromo` root fields (`c10: checkPromo(...)`, `c11: checkPromo(...)`, ...) inside a single HTTP POST body. Because throttling meters HTTP transport calls instead of resolver invocations or query cost, a customer can enumerate all 10 candidate promo codes (`VIP-10` through `VIP-19`) in one request and defeat brute-force protection.

## Verification Walkthrough

1. Sign in to MiniMart as `alice` / `alice123` and observe on the Loyalty API console that sending individual `checkPromo` HTTP requests triggers `HTTP 429` after 3 requests.
2. Construct a single GraphQL query containing 10 distinct aliases (`c10` through `c19`) invoking `checkPromo(code: "VIP-10")` through `checkPromo(code: "VIP-19")` and submit it to `POST /api/graphql`.
3. Confirm the endpoint processes all 10 lookups in 1 HTTP call, returning `valid: true`, `tier: "vip-platinum"`, and your dynamic tenant flag in `rewardToken` for the matching alias.

## Vulnerable Pattern

```ts
router.post('/api/graphql', ctx.needTenant, ctx.needActor, (req, res) => {
  const parsed = parseAliasedRootQuery(req.body?.query ?? '');
  if ('error' in parsed) return res.status(400).json({ errors: [{ message: parsed.error }] });

  // Counts only 1 HTTP request regardless of how many aliased checkPromo calls are batched
  const usedCalls = readHttpCallCount(db);
  if (usedCalls >= MAX_HTTP_PROMO_REQUESTS) {
    return res.status(429).json({ errors: [{ message: 'Rate limit exceeded.' }] });
  }
  incrementHttpCallCount(db, usedCalls + 1);
  return res.json({ data: executePromoLookups(parsed.fields) });
});
```

## Fixed Implementation

```ts
const MAX_ALIASES_PER_QUERY = 1;
const MAX_PROMO_RESOLVER_CALLS = 3;

router.post('/api/graphql', ctx.needTenant, ctx.needActor, (req, res) => {
  const parsed = parseAliasedRootQuery(req.body?.query ?? '');
  if ('error' in parsed) return res.status(400).json({ errors: [{ message: parsed.error }] });

  const promoCalls = parsed.fields.filter((f) => f.name === 'checkPromo').length;
  if (promoCalls > MAX_ALIASES_PER_QUERY) {
    return res.status(400).json({
      errors: [
        { message: 'Query complexity limit exceeded: at most 1 checkPromo operation per request.' },
      ],
    });
  }

  // Meter rate limit by resolver execution count rather than HTTP request count
  const usedCalls = readPromoResolverCallCount(db);
  if (usedCalls + promoCalls > MAX_PROMO_RESOLVER_CALLS) {
    return res
      .status(429)
      .json({ errors: [{ message: 'Rate limit exceeded for promo verification.' }] });
  }
  incrementPromoResolverCallCount(db, usedCalls + promoCalls);
  return res.json({ data: executePromoLookups(parsed.fields) });
});
```

## Remediation Checklist

- Meter GraphQL rate limits by actual resolver executions and weighted query complexity cost rather than counting HTTP requests alone.
- Cap maximum field aliases, query depth, and operation count per GraphQL document before execution begins, rejecting oversized queries with `400` or `429`.
- Disable array-based HTTP query batching on sensitive authentication, coupon, or OTP verification GraphQL endpoints.
- Use high-entropy, non-sequential promotional codes alongside server-side resolver throttling and automated alias-batching tests.
