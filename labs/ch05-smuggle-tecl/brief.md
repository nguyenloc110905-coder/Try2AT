The front-end stamps `X-Forwarded-For` on every request. The application serves `/admin/export` only to requests without it. Here the front-end reads chunks and the application reads `Content-Length`.

Use the **Raw HTTP** tab inside the lab to send requests.

**Scope:** Test only within the lab origin opened by clicking _Access the lab_.
