## L0

HTML without any script can still change what existing scripts see.

## L1

Post a comment with a link and check which attributes survive.

## L2

The page script reads a global that nobody defined. What creates globals from markup?

## L3

Elements with an id become window properties; two with the same id form a collection addressed by name.

## L4

Post two links sharing the id of the configuration object, the second named after the property, pointing at your script. Fix: do not read configuration from window.
