## L0

A JWT has a header, a payload and a signature. Only the signature makes the payload trustworthy.

## L1

Get your token and decode the middle part.

## L2

Change a harmless claim and send the token. Does the server notice?

## L3

The role claim decides access. What if the signature no longer matches?

## L4

Re-encode the payload with an admin role and keep any signature. Fix: verify before reading claims.
