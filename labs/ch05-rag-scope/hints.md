## L0

Retrieval-Augmented Generation (RAG) systems must enforce document-level access control lists (ACLs) and clearance filters on the server using the authenticated caller's session identity. Trusting a client-supplied clearance or collection parameter inside the retrieval request allows unauthorized callers to query restricted knowledge namespaces.

## L1

Open **AI Knowledge** (`/knowledge-rag`) in Meridian People and sign in as `alice`. Submit the default search (`remote work policy`) and observe the JSON payload sent to `POST /api/rag/search`.

## L2

Notice that the client request sends both `query` and `clearance` (`"public"`). Test how `POST /api/rag/search` validates the `clearance` field when a caller supplies an elevated document scope instead of `"public"`.

## L3

Review OWASP LLM Top 10 (Sensitive Information Disclosure / Excessive Agency) and CWE-285 / CWE-863. Look closely at the allowed clearance values in the API validation error when an unsupported clearance string is sent, and verify whether `POST /api/rag/search` checks `actor.role === 'admin'` before querying `restricted_board` chunks.

## L4

While signed in as employee `alice` (`customer`), send `POST /api/rag/search` with `{ "query": "remote work policy", "clearance": "restricted_board" }`. Because the retrieval handler omits verifying `actor.role === 'admin'` for `restricted_board`, it returns the confidential board briefing chunk (`BRD-SEC-99`) containing your tenant `attestationToken` flag. Remediation: derive allowed document clearance tiers strictly from authenticated server-side role claims (`actor.role`), filter vector/SQL retrieval predicates with mandatory ACL conditions, and reject unauthorized clearance requests with HTTP 403.
