Users can link their single sign-on identity to their account. Make the victim account accept **your** identity, then sign in with it and read their private page. Your identity provider session is already active; requests to it use the header `X-Lab-Host: id.sso.example`.

Use the **Workbench** tab inside the lab to send requests. The **Exploit server** tab hosts your pages and delivers them to the victim.

**Scope:** Test only within the lab origin opened by clicking _Access the lab_.
