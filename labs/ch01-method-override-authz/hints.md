## L0

Some frameworks let one HTTP method pretend to be another for old clients.

## L1

Try a plain DELETE and note the refusal.

## L2

Which methods are you allowed to use, and could one of them carry another?

## L3

There is a widely used header for overriding the method.

## L4

Send a POST with X-HTTP-Method-Override set to DELETE. Fix: authorize the effective action.
