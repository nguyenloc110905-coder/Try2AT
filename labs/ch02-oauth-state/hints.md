## L0

The callback must prove that the same browser started the flow.

## L1

Start linking and look at each redirect without following it.

## L2

What ties the authorization code to the person who receives the callback?

## L3

A code issued to you can be spent in someone else’s browser.

## L4

Get a code for your identity, have the victim open the callback with it, then sign in with SSO. Fix: a per-session state parameter.
