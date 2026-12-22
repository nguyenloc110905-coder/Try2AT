## L0

A valid signature says who wrote the bytes, not what they mean to each reader.

## L1

Have the sandbox sign something and deliver it to the shop unchanged.

## L2

The signer validates your JSON before signing the exact text. What if a key appears twice?

## L3

One parser keeps the first occurrence, the other the last.

## L4

Send text with amount 1 first and amount 500 second to the signer, then forward it. Fix: reject duplicate keys and sign a canonical form.
