## L0

Two parsers rarely agree on how to read an unusual header line.

## L1

Try variations of the Transfer-Encoding line until the front-end accepts both headers, then look for a page that echoes what it receives.

## L2

You cannot guess the role header. Which request on this connection will contain it, and which feature could store or echo it for you?

## L3

A search page repeats your term; an unfinished search can swallow the request that follows.

## L4

Smuggle an unfinished search to reveal the header, then smuggle a request for /admin carrying that header with an admin value. Fix: parse strictly and authenticate tiers to each other.
