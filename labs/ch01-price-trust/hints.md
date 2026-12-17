## L0

Authoritative business data such as product pricing, tax rates, and discount limits must always be loaded from server-side storage. Any value transmitted by the browser—even inside a hidden form field or JSON request body—is user-controlled input.

## L1

Sign in as `alice`, open the **Express Checkout** page from the navigation bar, and inspect all parameters sent when submitting the purchase form.

## L2

Notice that the checkout form submits a price field alongside the product identifier and quantity. Does the server verify that submitted price against the catalog database before deducting store credit?

## L3

Technique: inspect the HTTP request sent to `/express-checkout/confirm` using browser DevTools or an intercepting proxy, observe the `unitPrice` parameter (in cents), and test whether submitting a lower positive value within Alice's balance is accepted by the server. Reference: OWASP WSTG Business Logic Testing — Test Integrity Checks.

## L4

Sign in as `alice` / `alice123` (balance: `$25.00` / `2500` cents). On `/express-checkout`, the hidden form field `unitPrice` defaults to `48000` (`$480.00`), which fails with an insufficient store credit error. Because `POST /express-checkout/confirm` trusts `req.body.unitPrice` instead of reading `products.price` from SQLite, submitting `{ productId: 1, qty: 1, unitPrice: 100 }` (`$1.00`) passes the balance check, creates the order, and reveals your tenant flag. Remediation: ignore client-supplied prices completely and always compute `total = qty * product.price` from the authoritative catalog record on the server.
