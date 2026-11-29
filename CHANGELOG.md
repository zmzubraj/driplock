# Changelog

Gno packages cannot be changed once published, so each realm release goes to a new path. The `p/schedule` package and the `r/dripdemo` token are shared by every release.

## v2 (2026-11-28)

Published at `gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2`, height 1479176. Fixes from the [security review](AUDIT.md):

- Proof of Lock compares the escrow ledger with the realm's real bank or token balance. "Reconciled" now requires both checks, and a shortfall shows a warning (F1).
- Functions that take no payment refuse `-send`, so a mistaken deposit reverts instead of being trapped (F2).
- A stream's creation entry is never dropped from its history. Statements list trimmed events with exact totals (F3).
- Statements read an address's most recent streams, so unsolicited dust cannot hide new activity (F4).
- The Proof of Lock balance check still runs past the 500-stream scan cap (F5, mitigated).
- `ListStreams` ends at the largest id instead of wrapping (F6). The escrow ledger refuses overflow (F7). GRC20 pages are labeled as such (F8).
- 7 regression tests, 64 in total.

## v1 (2026-11-28)

Published at `gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock`. This is the version shown in the demo video.

- Coin and GRC20 streams: continuous or stepped schedules with a cliff, and batch creation.
- Cancel windows fixed at creation, lost-key recovery, recipient transfer and relayed withdrawals.
- Proof of Lock with a 12-month unlock calendar, per-address statements with CSV, paginated pages and read APIs.
