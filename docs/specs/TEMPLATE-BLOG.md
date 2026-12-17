# PulseBlog Template Specification (`template: blog`)

> **Runtime:** `apps/lab-shop/templates/blog.ts` · **Default Theme:** `pulseblog` (`apps/lab-shop/themes/pulseblog.json`)

The `blog` template powers editorial, content-management, XSS, CSRF, SSRF, and authorization labs inside a realistic security research publication (**PulseBlog**).

---

## 1. Per-Tenant SQLite Schema (`migrateBlog`)

All editorial data is stored inside the active tenant's SQLite database with explicit `tenant_id` columns and indexes:

| Table           | Columns                                                                                                                                                                           | Purpose                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `posts`         | `id PK`, `author_id`, `tenant_id`, `slug`, `title`, `summary`, `body`, `category`, `author_name`, `author_bio`, `read_time`, `featured`, `published`, `secret_kind`, `created_at` | Editorial articles seeded per tenant on first open (`ensureBlogSeeded`). |
| `blog_comments` | `id PK`, `tenant_id`, `post_slug`, `author`, `website`, `body`, `created_at`                                                                                                      | Reader comments scoped by `(tenant_id, post_slug)`.                      |

---

## 2. SSR Pages & API Surface

| Method & Path                   | Auth                                                    | Behavior                                                                                                                                                              |
| ------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /`                         | Optional tenant (loads seed when tenant cookie present) | Magazine front page with featured article, category filter (`?category=`), keyword search (`?q=`), and editorial sidebar.                                             |
| `GET /post/:slug`               | `needTenant`                                            | Full article reader with author bio, reading time, and tenant-local comments thread.                                                                                  |
| `POST /post/:slug/comments`     | `needTenant`                                            | Inserts a new tenant-local comment (`author`, `website`, `body`). Default handler escapes all HTML via `escHtml()` and validates `http://` / `https://` website URLs. |
| `GET /api/posts`                | `needTenant`                                            | Returns published tenant articles (`?category=&q=`).                                                                                                                  |
| `GET /api/posts/:slug/comments` | `needTenant`                                            | Lists comments for a specific article within the caller's tenant.                                                                                                     |
| `GET /account`                  | `needTenant`                                            | Author/subscriber sign-in and profile view.                                                                                                                           |

---

## 3. Approved Vulnerability Injection Points & Invariants

- **Injection points (custom `routes.ts` per lab):**
  - Comment rendering (`body` or `website` `href`) for Stored XSS / `javascript:` URI labs.
  - Search query reflection (`?q=`) for Reflected / DOM XSS labs.
  - Draft article access (`published = 0`) for IDOR / Access Control labs.
  - Comment author profile/email update for CSRF / SameSite labs.
- **Non-negotiable invariants:**
  - `ctx.needTenant` MUST guard every route accessing `posts` or `blog_comments`.
  - Default template ALWAYS escapes rendered HTML; labs weaken escaping ONLY on the single target field annotated with `// VULN(<id>)`.
  - Seed articles NEVER contain `FLAG{...}` literals or call `flagFor()`.
