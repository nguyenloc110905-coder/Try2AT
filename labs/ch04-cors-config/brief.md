TradeHub Marketplace provides a B2B partner integration feature accessible from the **Partner Export** (`/partner-access`) page, backed by the authenticated endpoint `GET /api/account/export-key`.

The endpoint is intended to allow only approved TradeHub partner domains to read account export metadata with browser credentials enabled.

Sign in to the storefront, inspect how `GET /api/account/export-key` responds to cross-origin `Origin` headers (for example `Origin: https://partner-preview.example`), confirm whether the server reflects arbitrary origins alongside `Access-Control-Allow-Credentials: true`, and retrieve your tenant audit key.

**Storefront Credentials:** `alice` / `alice123`

**Scope:** Test only inside your assigned TradeHub lab tab.
