Meridian People publishes its internal employee directory through the corporate HR intranet and a companion JSON endpoint (`GET /api/directory?department=public`), linked from the **Directory Feed** (`/directory-feed`) page.

HR Compliance administrators also store restricted oversight registers under a separate `executive_compliance` scope.

Review how `GET /api/directory` validates and authorizes its `department` query filter after signing in as a standard employee, determine whether standard employees can read restricted compliance entries, and retrieve your tenant verification token.

**Employee Credentials:** `employee` / `employee123`

**Scope:** Test only inside your assigned Meridian People lab tab.
