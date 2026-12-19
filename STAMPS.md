# Stamps

## Reticulum network traffic

Reticulum 1.6.1 stamps destination announces and path requests by default.
It also stamps link requests when the destination advertises a cost.
The first announce for a destination can take time. Reticulum caches the
completed stamp for reuse.

ciXnet limits stamp generation to one worker in `interface_config.py`.
Android uses `RNS.Stamps.job_simple` because the embedded runtime cannot fork.

## LXMF messages

A recipient can advertise a proof-of-work cost for incoming messages.
LXMF 1.3.1 handles the cost and any available tickets when the outbox calls
`LXMRouter.handle_outbound`. A propagation node can require additional work
for a relay copy. The conversation shows **Generating stamp** while either
calculation runs.

ciXnet registers local delivery identities without an inbound stamp cost.
A stamp covers computational work. Sender authentication uses a signature.

## Messages awaiting a public key

When the sender's key is missing, ciXnet stores the signed bytes locally and
requests a path. The message appears in chat and triggers notifications only
after signature verification succeeds. The queue holds up to 100 messages or
64 MiB across identities. Entries expire after seven days.

## Follow-up work

- Consider a user-configurable ceiling for outgoing stamp costs.
- Test optional inbound enforcement with stamped, unstamped, invalid and
  ticket-assisted messages before exposing per-identity settings.
- Test network enforcement and propagation-node costs independently.
