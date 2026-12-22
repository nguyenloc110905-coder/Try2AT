## L0

An access token says who the user is and which client it was issued to.

## L1

Read the shop error messages as you vary the token.

## L2

You can obtain a token for your own app from any visitor. Which checks would stop the shop from accepting it, and how are they written?

## L3

The shop requires the profile scope and looks for its own name inside the client id.

## L4

Register a client whose id contains the shop client name, collect the victim token with scope profile, and replay it. Fix: compare the audience exactly.
