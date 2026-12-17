## L0

Multi-step workflows must verify prerequisite state on the server at every step. Assuming users will only reach a confirmation URL through the previous form creates a state-machine validation gap.

## L1

Sign in as `alice`, add the Tailored Belgian Linen Coat to your bag, and look at the Checkout page routes.

## L2

When you attempt to pay with insufficient credit on `/checkout`, Step 1 rejects the order. What happens if you request the confirmation step URL directly while the item is still in your bag?

## L3

Technique: inspect the checkout step URLs and test whether `/checkout/confirm` verifies that payment authorization succeeded in the session. Reference: OWASP WSTG Business Logic Testing — Test Ability to Forge Requests / Skip Steps.

## L4

Sign in as `alice` / `alice123`, add product 1 (Tailored Belgian Linen Coat) to your cart via `/product/1` or `POST /cart/add`, and navigate directly to `/checkout/confirm` without passing `/checkout/pay`. Because `/checkout/confirm` does not require `session.checkoutStep === 2`, it confirms the order and reveals your flag. Remediation: enforce server-side state transitions and bind each confirmation to an authorized payment record.
