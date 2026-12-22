## L0

Your value may end up inside another request made by the server.

## L1

Look up a user and read the debug information in errors.

## L2

What happens if your value contains characters that have a meaning in a query string?

## L3

An encoded ampersand starts a new parameter; an encoded hash cuts off the rest.

## L4

Add your own fields parameter and truncate the server one. Fix: encode values when building internal requests.
