## L0

The cache and the application may read one path differently.

## L1

Open your account page with something extra after it and look at the X-Cache header.

## L2

Which address would make the application serve the account and the CDN treat it as static?

## L3

The member must be the first to request that address.

## L4

Send the member a link like the account path plus a fake style sheet, then request the same address. Fix: cache by content type and Cache-Control.
