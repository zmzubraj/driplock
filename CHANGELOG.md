# Changelog

Gno packages cannot be changed once published, so each realm release goes to a new path. The `p/schedule` package and the `r/dripdemo` token are shared by every release.

## v3 and the multi-page site (2026-12-07)

v3 is published at `gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v3` (realm address `g1xjjk2t8aq2k87qtyuwc3rax22vnk0hppp0nl8n`), height 1688054. The escrow, payment and cancel rules are the v2 code. It adds read-only features:

- The realm draws its own SVG charts: each stream page has an unlock-schedule chart (cliff, cancel window, steps), and Proof of Lock has the twelve-window unlock calendar. 7 tests.
- `DashboardJSON(address)` returns everything an address sends and receives as one JSON document, newest 50 per side, from a free query. 5 tests.
- 76 Gno tests in total.
- Evidence from two different accounts: eight transactions with a second key (streams in both directions, two refusals when the wrong party calls, two exact withdrawals). `scripts/evidence-two-accounts.sh`, `docs/evidence/two-accounts/`.

Website, no realm change:

- The site is six pages with header menus (Try it, Learn, Docs): home, interactive demo, use it, My wallet, about, docs. The home page keeps the hero, the four differences and links to the rest.
- Connect wallet sits in the header, stays connected across pages, and has My wallet under it.
- My wallet shows balances, what is ready to withdraw, what is locked, and every stream the address sends or receives, from `DashboardJSON`.
- Team payments: paste `address, amount` lines or load a CSV, up to 50 recipients in one `CreateCoinStreamBatch` call.
- GRC20 streams with the free DRIP token: Approve and create go in one wallet request.
- Checked with a real Adena wallet on v3: a two-person team payment, a DRIP stream, and Withdraw and Cancel from My wallet. The four transactions are in [docs/ONYX-EVIDENCE.md](docs/ONYX-EVIDENCE.md).
- 45 JavaScript tests (36 wallet module, 9 page structure).

## Website and evidence (2026-11-30)

No realm change; v2 stays as published.

- The website has a testnet panel: connect an Adena wallet, start a GNOT stream, withdraw or cancel. Terms are checked in the page before the wallet opens, and a `gnokey` command is shown for visitors without a wallet. The module behind it has 15 tests.
- [docs/ONYX-EVIDENCE.md](docs/ONYX-EVIDENCE.md): 14 real transactions on onyx-1, each verified against the RPC, produced with `scripts/evidence-onyx.sh`.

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
