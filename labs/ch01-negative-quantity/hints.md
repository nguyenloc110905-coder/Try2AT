## L0

Business logic flaws accept input that is well formed but makes no sense.

## L1

Place a small order and read how the total is computed.

## L2

Which quantities does the server accept?

## L3

An order can have several lines, and the total is their sum.

## L4

Add another line with a negative quantity so the total falls between 0 and 100. Fix: require positive quantities.
