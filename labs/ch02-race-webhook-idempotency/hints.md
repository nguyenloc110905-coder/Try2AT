## L0

An idempotency key should identify one request, completely.

## L1

Pay a cheap order twice with the same key and compare the answers.

## L2

What parts of the request does the server compare when it sees a known key?

## L3

The order id lives in the address, not in the body.

## L4

Pay the sticker order, then send the same key and body to the expensive order and fulfil it. Fix: include method, path and body in the key record.
