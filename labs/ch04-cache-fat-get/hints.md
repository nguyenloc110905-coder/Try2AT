## L0

A cache key is a summary of a request; anything left out can still change the answer.

## L1

Request the script, watch X-Cache and Age, and try parameters in the address.

## L2

Parameters in the address are part of the key. Where else could the application read a parameter that the cache ignores?

## L3

A GET request is allowed to carry a body, and entries expire after a few seconds.

## L4

When the entry has expired, send a GET with a form body naming your API, then let the member visit. Fix: ignore bodies on GET or include them in the key.
