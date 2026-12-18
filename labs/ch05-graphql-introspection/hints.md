## L0

Leaving GraphQL introspection enabled on production APIs reveals internal query fields and types. If those resolvers omit server-side role authorization checks, standard authenticated users can invoke internal operations directly. See OWASP API Security Top 10: API5 Broken Function Level Authorization and API9 Improper Inventory Management.

## L1

Open the GraphQL Explorer link in the TradeHub navigation bar and test how `POST /api/graphql` responds to catalog queries and metadata introspection queries.

## L2

Submit a GraphQL introspection query using `__schema` against `POST /api/graphql`. Review the fields listed under the `Query` root type to spot any internal operation.

## L3

Technique: inspect the root `Query` fields returned by `{ __schema { queryType { name } types { name fields { name } } } }` and verify whether each internal field enforces administrative role checks when invoked with a standard buyer session. Reference: OWASP API Security Top 10 (API5 & API9).

## L4

Sign in as `alice` / `alice123`, send `{ __schema { types { name fields { name } } } }` to `POST /api/graphql` to discover `internalAuditRecord`, then run `{ internalAuditRecord { service status verificationToken } }` while authenticated. The response returns your flag in `data.internalAuditRecord.verificationToken`. Remediation: enforce strict role-based authorization inside every resolver and disable production schema introspection where not required.
