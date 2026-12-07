<p align="center">
  <img src="docs/assets/banner.jpg" alt="Driplock: token vesting on gno.land, with the proof on chain" width="100%">
</p>

<p align="center">
  <a href="https://github.com/zmzubraj/driplock/actions/workflows/test.yml"><img src="https://github.com/zmzubraj/driplock/actions/workflows/test.yml/badge.svg" alt="test"></a>
  <img src="https://img.shields.io/badge/gno-v1.8.0-0c4a55" alt="gno v1.8.0">
  <a href="https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4"><img src="https://img.shields.io/badge/onyx--1-live-38c2d6" alt="live on onyx-1"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-lightgrey" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4">Live realm</a> ·
  <a href="https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4:lock/coin:ugnot">Proof of Lock</a> ·
  <a href="https://driplock.vercel.app">Website</a> ·
  <a href="https://driplock.vercel.app/wallet.html">My wallet</a> ·
  <a href="docs/SPEC.md">Spec</a> ·
  <a href="AUDIT.md">Security review</a>
</p>

Driplock locks GNOT or any GRC20 token and releases it on a schedule: continuous, in monthly steps, on an ease-in or ease-out curve, or in chosen tranches, with an optional cliff. The chain itself publishes what is locked, when it unlocks, and who can still take it back. There is no frontend, indexer or server to trust: every page, including its charts, is rendered by the contract from its own state.

## Why

| Problem | Driplock |
|---|---|
| "Team tokens are locked" is a claim holders cannot check. Unlock calendars live in off-chain trackers. | **Proof of Lock.** A page per token, served by the chain. It shows what is locked, what the contract actually holds, what is still vesting, what senders could still cancel, and the next 12 months of unlocks, drawn as an SVG chart by the realm itself. |
| Admins can revoke vesting without warning. | **Binding cancel terms.** The cancel window is fixed at creation, shown on the stream's page and enforced on chain. Vested value can never be taken back. |
| A lost key loses every future unlock. | **Lost-key recovery.** The recipient names a backup and an inactivity window. Only the recipient's own actions reset the timer. |
| Shared-pool vesting contracts are drained through share-accounting bugs (UNCX lost about $86k, then about $1.5M across four chains). | **Exact per-stream accounting.** No shares. A per-asset escrow ledger refuses any payout above deposits, and Proof of Lock checks it against the real balance. |
| Accounting for vesting payouts is left to the user. | **Statements.** Every movement per address, with a CSV to paste into a spreadsheet. |
| Paying a team means one transaction per person. | **Team payments.** `CreateCoinStreamBatch` opens up to 50 streams from one payment, all or nothing. |
| Finding out what a wallet sends and receives needs an indexer. | **`DashboardJSON`.** One free query returns every stream an address sends and receives. The website's My wallet page reads only this. |

The evidence and the alternatives considered are in [docs/RATIONALE.md](docs/RATIONALE.md).

<p align="center">
  <img src="docs/assets/proof-of-lock.jpg" alt="The live Proof of Lock page for GNOT on the Onyx testnet, with the unlock calendar chart" width="88%">
  <br><sub>The live Proof of Lock page for GNOT on v4, chart and tables both rendered by the realm on onyx-1.</sub>
</p>

## How it works

```mermaid
flowchart LR
  callers(["Senders, recipients,<br/>backups, relayers"]) -->|calls| realm["r/driplock<br/>streams and escrow ledger"]
  realm -->|VestedAt| schedule["p/schedule"]
  realm -->|pays out| assets["banker and<br/>GRC20 tokens"]
  realm -->|"Render()"| pages["gnoweb pages"]
```

- **`p/schedule`** is pure math with no state, so any realm can import it. `VestedAt` is exact integer arithmetic (`q*e + (r*e)/d`) and cannot overflow for any int64 total up to 50 years.
- **`r/driplock`** holds the escrow. Each stream records its schedule, what was withdrawn and refunded, its cancel window and its recovery settings. Payouts lower a per-asset escrow ledger that can never go below zero.
- **Pages** are the realm's `Render()` output, served by gnoweb straight from chain state.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/schedule-dark.svg">
  <img src="docs/assets/schedule-light.svg" alt="Vested share of a 12-month grant with a 3-month cliff: continuous versus monthly steps" width="100%">
</picture>

A stream moves through these states:

```mermaid
stateDiagram-v2
  direction LR
  [*] --> BeforeCliff
  BeforeCliff --> Streaming: cliff
  Streaming --> FullyVested: end
  FullyVested --> Completed: withdraw rest
  BeforeCliff --> Canceled: cancel
  Streaming --> Canceled: cancel
```

A sender can cancel only inside the window fixed at creation. Whatever has vested by then stays claimable by the recipient.

## Functions

| Function | Caller | Effect |
|---|---|---|
| `CreateCoinStreamFor(recipient, cliffSeconds, durationSeconds, periodSeconds, cancelSeconds)` | Sender, with `-send` | Times relative to now. `period = 0` is continuous. `cancelSeconds = 0` is never cancelable; equal to `cliffSeconds` means "cancelable only before the cliff". |
| `CreateCoinStream(recipient, start, cliff, end, period, cancelUntil)` | Sender, with `-send` | The same, with absolute Unix times. |
| `CreateCoinStreamBatch(recipients, amounts, cliffSeconds, durationSeconds, periodSeconds, cancelSeconds)` | Sender, with `-send` | Up to 50 recipients from one payment. All or nothing. |
| `CreateCoinStreamShaped(recipient, shape, cliffSeconds, durationSeconds, periodSeconds, cancelSeconds)` | Sender, with `-send` | v4. `shape` is `linear`, `ease-in` (slow start, fast finish) or `ease-out` (fast start, slow finish). Cancel refunds what the curve has not yet vested. |
| `CreateCoinStreamTranches(recipient, offsets, shares, cliffSeconds, cancelSeconds)` | Sender, with `-send` | v4. Up to 24 payouts. `offsets` are seconds after now, rising; the last one is the duration. `shares` are basis points adding up to 10000, for example `"120,240,360"` and `"2500,2500,5000"`. |
| `CreateGRC20StreamFor(...)`, `CreateGRC20Stream(...)`, `CreateGRC20StreamShaped(...)`, `CreateGRC20StreamTranches(...)` | Sender: a user or a realm | Pulls an exact amount from an allowance. Approve `Address()` first. |
| `Withdraw(id)` | Recipient | Collects everything vested. Counts as activity. |
| `WithdrawFor(id)` | Anyone | Triggers the payout; the money always goes to the recipient. |
| `Cancel(id)` | Sender, inside the window | Refunds the unvested part. The vested part stays with the recipient. |
| `TransferRecipient(id, newRecipient)` | Recipient | Moves the stream, for example after a key rotation. |
| `SetBackup(id, backup, inactivitySeconds)`, `Ping(id)` | Recipient | Names a recovery address (1 day to 10 years of inactivity) and proves activity. |
| `ClaimAsBackup(id)` | Backup | Takes over after the inactivity window. |
| `GetStream`, `ListStreams`, `GetLockSummary`, `StreamCount`, `Address` | Anyone, including realms | Read APIs that return value copies. `ListStreams` uses cursor pages of up to 50. |
| `DashboardJSON(address)` | Anyone, as a free query | One JSON document with the newest 50 streams an address receives and the newest 50 it sends, with amounts, vesting, status and cancel terms. |

Only the coin create functions accept `-send`; every other function refuses attached coins, so a mistaken deposit reverts.

## Pages

| Path | Shows |
|---|---|
| `/r/<ns>/driplock/v4` | Usage, value locked per asset, and the latest streams (`?page=N`). |
| `:<id>` | One stream: progress, an unlock-schedule chart, amounts, unlock style, cancel terms, recovery status, actions. |
| `:lock/<asset key>` | Proof of Lock and the unlock calendar as a chart, for example `:lock/coin:ugnot`. |
| `:addr/<g1...>` | Streams an address receives and sends (`?after=<id>` for the next page). |
| `:statement/<g1...>` | Every movement for that address, plus a CSV block. |

<table>
  <tr>
    <td width="50%"><img src="docs/assets/stream.jpg" alt="A v4 stream page for a canceled ease-in stream: the chart shows the curve it would have followed and where the sender stopped it"></td>
    <td width="50%"><img src="docs/assets/statement.jpg" alt="A statement page with its CSV export"></td>
  </tr>
  <tr>
    <td align="center"><sub>A stream: terms in plain words, plus the unlock-schedule chart the realm draws itself.</sub></td>
    <td align="center"><sub>A statement, with CSV for accounting.</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/wallet.jpg" alt="The My wallet page: balances, totals by asset and the streams an address receives" width="88%">
  <br><sub>The website's My wallet page, which reads <code>DashboardJSON</code> for one address. This capture used a read-only stand-in for the wallet connection, so nothing was signed; the numbers are the deployer's real on-chain streams. <code>scripts/capture-screenshots.py</code> remakes all four images.</sub>
</p>

## Quick start

**In the browser:** the [website](https://driplock.vercel.app) has one page per job, linked from its header menus.

| Page | What you do there |
|---|---|
| [Interactive demo](https://driplock.vercel.app/demo.html) | Slide through a grant and watch the cliff, the cancel window and the lost-key backup act. |
| [Use it](https://driplock.vercel.app/app.html) | Connect an Adena wallet on Onyx, then start a GNOT or DRIP stream, withdraw or cancel. [Pay a team](https://driplock.vercel.app/app.html#batch) takes up to 50 `address, amount` lines or a CSV. |
| [My wallet](https://driplock.vercel.app/wallet.html) | Balances, what is ready to withdraw, what is still locked, and every stream you send or receive, read from the chain with `DashboardJSON`. |
| [About](https://driplock.vercel.app/about.html), [Docs](https://driplock.vercel.app/docs.html) | Why it exists and how it compares; how to run it, the security review and the on-chain evidence. |

The site builds each call and Adena shows it to you before anything is signed. The site never holds a key. Without a wallet extension it prints the same call as a `gnokey` command.


Run the three packages on a local node:

```bash
gnodev local -C /path/to/driplock \
  -paths gno.land/p/zdev/driplock/schedule,gno.land/r/zdev/driplock,gno.land/r/zdev/dripdemo
# open http://localhost:8888/r/zdev/driplock
```

Or use the live realm (v4) on onyx-1. A 12 GNOT team grant over 12 months in monthly steps, with a 3-month cliff, cancelable only before the cliff:

```bash
M=2592000   # 30 days
gnokey maketx call -pkgpath gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4 \
  -func CreateCoinStreamFor \
  -args <recipient> -args $((3*M)) -args $((12*M)) -args $M -args $((3*M)) \
  -send 12000000ugnot -gas-fee 1000000ugnot -gas-wanted 80000000 -broadcast \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>
```

Local paths use the placeholder namespace `zdev`; the deploy scripts replace it with the deployer's address.

## Security

The realm follows gno.land's contract review checklist (`docs/resources/gno-ai-contract-review.md` in gnolang/gno):

- Caller identity always comes from `cur.Previous().Address()`, never from an argument.
- Coin payments use the required pair `IsUserCall()` plus `OriginSend()`. Wrapper realms and `maketx run` scripts are rejected.
- GRC20 pulls take an exact amount from the caller's own allowance, through the canonical `grc20reg` token.
- State is written before any transfer. Batches are validated before any write.
- Read APIs return value copies; no internal tree is exported.
- `Render` validates every path segment, escapes user values, caps every loop, and makes CSV cells inert in spreadsheets.

A self-review on 2026-11-28 found 8 issues. None let anyone take funds they were not owed. Seven are fixed in v2 and one is mitigated; each fix has a regression test. See [AUDIT.md](AUDIT.md). It is not an independent audit. The review covers the v2 code. v4 adds curve shapes in a new schedule package and four create functions; they have 24 new tests but were not part of that review. v3 added two read-only files, `chart.gno` and `dashboard.gno`, which hold no funds and change no state; they have their own tests but were not part of that review.

**Known limits:** a GRC20 token's own admin controls its ledger, so stream only tokens you trust (Proof of Lock shows a warning if Driplock's balance is drained). Past 500 live streams of one asset, Proof of Lock stops itemizing streams, but the balance check still runs.

## Performance

Every list is paginated and every loop has a fixed cap. Streams, address indexes and the live per-asset index are AVL trees, and settled streams leave the live index. Gas measured with `gno test` on gno v1.8.0 against v1, with 200 live streams of one asset (v2 adds one balance read per Proof of Lock page):

| Operation | Gas |
|---|---|
| Create a stream | about 3.0M |
| Home page | about 6.9M |
| Address page (first page of 50) | about 19.3M |
| Statement page | about 14.5M |
| Proof of Lock with the 12-month calendar | about 117M |

A node's default query budget is 3,000,000,000 gas (`DefaultQueryMaxGas`), so a Proof of Lock page at the 500-stream cap uses about a tenth of it. These figures predate the charts and `DashboardJSON`; the gas of `DashboardJSON` is not measured (a query does not report it). It returns at most 50 streams per side, and it answered correctly on the live v3 realm with four streams.

## Tests

```bash
gno test ./p/... ./r/...
```

100 Gno tests (11 in `p/schedule`, 13 in `p/schedule/v2`, 76 in `r/driplock`) and 54 JavaScript tests (`node --test site/test/*.test.js`): 45 for the website's wallet module and 9 that check every page's header, links, anchors and scripts. CI runs lint and the Gno suite on gno v1.8.0, plus the JavaScript tests, on every push.

The rules are also shown on chain: [docs/ONYX-EVIDENCE.md](docs/ONYX-EVIDENCE.md) lists 44 transactions (deploys, demo streams, a cancel refund, withdrawals, a backup set, a stray-coin call the realm refuses, seven signed in a real Adena wallet, eight between two different accounts, and eight for v4: two deploys, tranches, ease-in and ease-out streams, a cancel that follows the curve and two withdrawals), each checked against the RPC.

- `p/schedule` is checked against a brute-force reference, for continuous and stepped schedules and extreme totals.
- `r/driplock` covers creation, the charts, `DashboardJSON`, withdrawals, cancel windows, step unlocks, batches, payment-guard bypass attempts, recovery and attempts to block it, Proof of Lock reconciliation, statements, pagination and hostile `Render` paths. `audit_test.gno` holds the regression tests from the security review.
- Mutation checks: bugs injected into the refund, access control, cancel window, step rounding, settlement, cancelable totals, recovery timer, statement indexing, payment guard and balance check each made the suite fail.

## Deploy

```bash
scripts/prepare-deploy.sh <g1 address>              # build under your namespace; changes nothing on chain
scripts/deploy-onyx.sh <g1 address> <gnokey key>    # publish in order, waiting for each package
scripts/seed-onyx-demo.sh <g1 address> <gnokey key> # optional demo streams
```

gnokey asks for the key's password on each transaction; the scripts never read or store it. Published packages cannot change, so a new realm version goes to a new path: set `REALM=driplock/v4` (or `v5`, and so on) for all the scripts. Onyx storage costs 100 ugnot per byte; each command caps its deposit.

## Deployments

| Version | Path on onyx-1 | Notes |
|---|---|---|
| v4 | [`r/g1c4p2…m7s8/driplock/v4`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4) | Current. Curve shapes: ease-in, ease-out and up to 24 tranches, on `p/schedule/v2`. Realm address `g13rfsfsghpxvw7fz0e7c8mpmj8u2lhk5z2nmsdy`. The website uses it. |
| v3 | [`r/g1c4p2…m7s8/driplock/v3`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v3) | On-chain SVG charts and `DashboardJSON`. Realm address `g1xjjk2t8aq2k87qtyuwc3rax22vnk0hppp0nl8n`. |
| v2 | [`r/g1c4p2…m7s8/driplock/v2`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2) | Security review fixes. Realm address `g1rv9dkcs7r8x5hpq2jmv8cuq7pmyjeegn5dap27`. Most of the on-chain evidence was recorded here. |
| v1 | [`r/g1c4p2…m7s8/driplock`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock) | First release, shown in the demo video. |
| shared | [`p/g1c4p2…m7s8/driplock/schedule`](https://onyx.testnets.gno.land/p/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/schedule) (v1 to v3), [`p/g1c4p2…m7s8/driplock/schedule/v2`](https://onyx.testnets.gno.land/p/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/schedule/v2) (v4), [`r/g1c4p2…m7s8/dripdemo`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/dripdemo) | The schedule package and the DRIP demo token, used by every version. |

Release notes are in [CHANGELOG.md](CHANGELOG.md).

## Repository layout

```
p/schedule/         vesting math (stateless, importable)
r/driplock/         the realm: escrow, streams, recovery, pages, read APIs
  driplock.gno      streams, payments, cancel and recovery
  lock.gno          Proof of Lock and the unlock calendar
  chart.gno         SVG charts (unlock schedule, unlock calendar)
  dashboard.gno     DashboardJSON, the read-only feed for wallets and the website
  statement.gno     per-stream history and statements
  render.gno        pages and formatting
r/dripdemo/         DRIP, a free demo GRC20 with an hourly faucet
scripts/            build, deploy, seed and evidence for onyx-1
site/               the website (driplock.vercel.app): six pages; wallet.js builds calls, session.js holds the wallet connection and header menus
docs/               specification, design rationale, on-chain evidence, README images
```

## License

[MIT](LICENSE)
