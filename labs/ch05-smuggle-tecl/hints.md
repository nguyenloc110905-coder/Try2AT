## L0

A proxy can only stamp the requests it knows about.

## L1

Call the export directly and read why it is refused.

## L2

If the application stops reading early, how is the rest of your chunked body interpreted?

## L3

A chunk size line is only a few bytes long.

## L4

Give a Content-Length that covers just the chunk size line, put a full request inside the chunk, then send another request. Fix: one framing rule, and do not trust the absence of a header.
