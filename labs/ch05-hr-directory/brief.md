Meridian People publishes its internal employee directory through the corporate HR intranet and a companion JSON endpoint (`GET /api/directory?department=public`), linked from the **Directory Feed** (`/directory-feed`) page.

HR Compliance administrators also store restricted oversight registers under a separate `executive_compliance` scope.

`GET /api/directory` refuses the restricted scope to standard employees. Find a way for your request to be checked as one thing and answered as another, and retrieve your tenant verification token.

**Employee Credentials:** `employee` / `employee123`

**Scope:** Test only inside your assigned Meridian People lab tab.
