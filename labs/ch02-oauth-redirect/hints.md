## L0

The token goes wherever the redirect URI ends up.

## L1

Try other redirect_uri values at the provider and see which are accepted.

## L2

The provider compares the start of the string. Can a string start correctly and still resolve elsewhere, and does the app have a page that forwards visitors?

## L3

Dot segments are resolved by the browser after the provider has compared the text.

## L4

Use a path that walks from the allowed prefix to the app redirector and on to your server, then read the fragment there. Fix: exact redirect URI matching.
