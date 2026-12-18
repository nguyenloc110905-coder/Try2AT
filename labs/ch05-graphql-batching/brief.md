MiniMart exposes a Loyalty GraphQL API (`POST /api/graphql`) alongside an interactive Loyalty API console for verifying two-digit VIP promo codes (`VIP-10` through `VIP-19`).

An HTTP request limiter blocks more than 3 promo-check HTTP requests per session, preventing sequential one-by-one guessing. Sign in as a MiniMart customer, bypass the HTTP-level rate limit by batching aliased `checkPromo` queries in a single GraphQL request, and retrieve your VIP reward token.

**Credentials:** `alice` / `alice123`

**Scope:** Test only inside the MiniMart lab tab.
