## L0

A valid signature proves something about one element, not about the whole document.

## L1

Fetch your response, submit it unchanged, then submit it with the name edited.

## L2

How does the verifier find the signed element, and how does the application find the user? Are those the same lookup?

## L3

The signature is found by ID anywhere in the document. The user is read from the assertion directly under Response. The original can live somewhere else.

## L4

Make a new assertion with a different ID and Subject admin directly under Response, and nest the signed original inside it, for example in an Advice element. Fix: consume exactly the element whose signature was verified.
