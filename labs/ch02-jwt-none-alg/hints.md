## L0

The JWT header names the algorithm, but the server must not let the caller choose it.

## L1

Decode the header of your token.

## L2

Editing the payload alone is rejected, so which other part of the token can you edit, and what does it tell the server to do?

## L3

The specification defines an algorithm that means no signature at all.

## L4

Set the header algorithm to none, set the admin role and leave the signature empty. Fix: pin the algorithm list.
