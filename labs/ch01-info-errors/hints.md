## L0

Information disclosure happens when an application unintentionally reveals internal metadata, debug endpoints, stack traces, or environment values in HTTP responses or headers.

## L1

Open your browser DevTools Network tab (or inspect HTTP headers) when loading the PageTurn Books homepage.

## L2

Look closely at custom `X-*` response headers returned with every page load. Does one of them point to an internal diagnostic path?

## L3

Technique: inspect custom HTTP response headers for internal routing hints and visit the disclosed diagnostic route. Reference: OWASP WSTG Information Gathering — Review Webpage Content for Information Leakage.

## L4

Inspect the response headers on `/` to find `X-Diagnostics-Path: /diagnostics`. Navigate to `/diagnostics` (or `GET /api/diagnostics`) to view the exposed runtime snapshot containing your flag. Remediation: disable debug headers and remove or strictly protect diagnostic endpoints behind internal network boundaries.
