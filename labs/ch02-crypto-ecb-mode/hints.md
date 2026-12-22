## L0

If equal blocks encrypt equally, blocks can be moved around.

## L1

Register emails of different lengths and compare the token lengths and repeats.

## L2

Where must your email end so that the role value starts a fresh block, and how can you get a block that begins with admin?

## L3

Padding follows the PKCS#7 rule; you can type it into the email with JSON escapes.

## L4

Craft one token whose second block is admin plus padding and one whose last block is only the role, then splice them. Fix: authenticated encryption.
