## L0

Two servers read the same bytes; they must agree where a request ends.

## L1

Send a request that states its length twice with different numbers and watch what happens to the next request.

## L2

The front-end reads one of the two headers and the application the other. What is left over for the application?

## L3

Leftover bytes are treated as the start of the next request.

## L4

Hide a complete request for /admin in the body that only the front-end counts, then send any second request. Fix: reject ambiguous lengths.
