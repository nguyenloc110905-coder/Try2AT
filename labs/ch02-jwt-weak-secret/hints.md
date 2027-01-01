## L0

An HMAC token is only as strong as its secret.

## L1

Get your token. The algorithm is HS256.

## L2

With one valid token in hand, how could you check whether a guessed secret is correct without contacting the server?

## L3

Try a short list of very common passwords as the HMAC key until the signature matches.

## L4

Recompute the HS256 signature for each common word, then sign an admin payload with the match. Fix: a long random secret.
