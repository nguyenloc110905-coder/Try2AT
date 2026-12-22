## L0

Retrieval filters are access control. Anything the caller can merge into them is part of that control.

## L1

Sign in as alice, search, and read every field of the JSON answer, not only the results.

## L2

The answer shows the filters that were applied. Does the request accept filters of its own, and which side wins when both name the same key?

## L3

Asking for the restricted tier in the obvious field is refused. A second field in the same request body is merged afterwards.

## L4

Send a filters object whose clearance key names the restricted tier. Fix: apply server filters last and allowlist the keys a caller may set.
