## L0

Improper API inventory management occurs when internal or administrative endpoints are left published in public OpenAPI documentation without matching server-side authorization checks. See OWASP API Security Top 10: API9 Improper Inventory Management.

## L1

Open the API Portal link in the TradeHub navigation bar and inspect the JSON schema file linked there.

## L2

Review the paths listed in `/api/openapi.json`. Which endpoint is documented as internal for partner operations, and does it verify your user role?

## L3

Technique: inspect `/api/openapi.json` to map all API endpoints and verify authorization enforcement on each route while authenticated as a standard buyer. Reference: OWASP API Security Top 10 (API5 & API9).

## L4

Sign in as `alice` / `alice123`, fetch `GET /api/openapi.json`, locate `/api/v2/internal/settlement-key`, and request `GET /api/v2/internal/settlement-key` with your buyer session. The response returns your flag in `exportToken`. Remediation: separate internal OpenAPI specs from public docs and enforce strict role-based authorization on all internal routes.
