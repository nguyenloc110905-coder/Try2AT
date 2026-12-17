## L0

Insecure Direct Object Reference (IDOR) occurs when a server accepts a client-supplied identifier and returns the matching record without verifying that the authenticated caller owns or is authorized to access that record. See OWASP Top 10: Broken Access Control.

## L1

Sign in as `alice` and inspect how the storefront fetches individual order receipts (`/orders/:id` and `/api/orders/:id`).

## L2

Look at the order IDs returned for your own account. Notice any gaps in the sequence? Does the server verify that a requested order ID belongs to the currently signed-in customer, or only that the order exists?

## L3

Technique: enumerate neighboring object identifiers around your own order IDs while authenticated as `alice`. Reference: https://owasp.org/www-project-web-security-testing-guide/ (Testing for Insecure Direct Object References).

## L4

Sign in as `alice` / `alice123`, list your orders via `GET /api/orders` (or `/orders`) to observe your numeric order ID range, then request neighboring IDs via `GET /api/orders/:id` (or `/orders/:id`). One of Bob's neighboring orders contains your unique flag in the `note` field. Remediation: enforce ownership (`WHERE id = ? AND user_id = ?`) on every object lookup or authorize explicit admin roles server-side.
