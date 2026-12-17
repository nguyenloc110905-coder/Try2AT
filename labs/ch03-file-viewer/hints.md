## L0

File-serving endpoints must canonicalize requested paths and verify that the resolved destination remains strictly inside the designated base directory before reading content.

## L1

Open the **Brochures** (`/brochures`) page in PageTurn Books and inspect the requests made to `GET /api/brochure?name=catalog.txt`. Note how filenames are passed as query parameters.

## L2

When a caller supplies relative parent directory segments in the `name` parameter of `GET /api/brochure`, does the backend enforce containment within `/public` or only normalize the path?

## L3

Technique: inspect how `GET /api/brochure` resolves relative paths against `/public` inside the tenant virtual store, and check whether navigating outside `/public` reaches `/home/demo/secret.txt`. Reference: OWASP WSTG-ATHZ-01 / CWE-22 Path Containment Verification.

## L4

The `/api/brochure` route resolves user-supplied filenames with `vfs.readNormalized('/public', name)` instead of `vfs.readContained('/public', name)`. Because normalization resolves parent segments without asserting that the final path starts with `/public/`, requesting `GET /api/brochure?name=../home/demo/secret.txt` (or `/home/demo/secret.txt`) reads the tenant's isolated `/home/demo/secret.txt` file containing the tenant flag. Remediation: switch to `vfs.readContained('/public', name)` (or reject any path containing `/` or `..` against a strict filename allowlist).
