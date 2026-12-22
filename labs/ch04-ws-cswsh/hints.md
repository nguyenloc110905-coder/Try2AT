## L0

Browsers attach cookies to WebSocket handshakes from any site, and CORS does not apply.

## L1

Send the handshake yourself with an unusual Origin header.

## L2

If the server accepts any origin, what can a script on your page do with the open socket?

## L3

The history frame returns past messages; your server can receive them.

## L4

Open the socket from your page, request history and forward each message to your log. Fix: check Origin and use a token.
