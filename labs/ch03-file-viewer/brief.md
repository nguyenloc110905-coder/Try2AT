PageTurn Books publishes downloadable storefront catalogs and reading guides through its **Brochures** (`/brochures`) page backed by `GET /api/brochure?name=catalog.txt`.

All files in this lab reside inside your isolated in-memory virtual file store (`TenantFileStore`). Public brochure text files live under `/public`, while tenant configuration notes and `/home/demo/secret.txt` sit outside the public folder.

Review how `GET /api/brochure` resolves the `name` query parameter, verify whether directory containment under `/public` is enforced, and retrieve your tenant verification token from `/home/demo/secret.txt`.

**Optional Customer Credentials:** `reader` / `reader123`

**Scope:** Test only inside your assigned PageTurn Books lab tab.
