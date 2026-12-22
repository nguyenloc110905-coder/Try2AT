## L0

A kid should select among known keys, nothing else.

## L1

Decode your token header and read what the key identifier looks like.

## L2

If kid is a path, which file on this server do you already know byte for byte?

## L3

Public static files are readable by everyone, including you.

## L4

Point kid at a public file with a relative path and sign with that file content. Fix: look keys up in a fixed table.
