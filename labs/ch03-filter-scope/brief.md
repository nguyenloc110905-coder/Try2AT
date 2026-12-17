PulseBlog publishes security engineering articles through its editorial storefront and a companion JSON feed endpoint (`GET /api/posts?visibility=published`), linked from the **Editorial Feed** (`/archive`) page.

Editors store upcoming embargoed briefings in the same posts table with an unpublished status before release.

Audit how `GET /api/posts` validates and authorizes its `visibility` query filter, determine whether standard readers can list unpublished internal drafts, and retrieve your tenant flag from the internal editorial briefing.

**Optional Reader Credentials:** `reader` / `reader123`

**Scope:** Test only inside your assigned PulseBlog lab tab.
