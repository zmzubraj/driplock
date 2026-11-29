# Design rationale

Why Driplock is built the way it is: the problems it targets, the evidence for them, what existing tools leave open, and what gno.land makes possible.

## Problems and evidence

| # | Problem | Evidence |
|---|---|---|
| P1 | Shared-pool accounting bugs drain vesting contracts. | UNCX vesting lost about $86k through a cancel-path double count. A later share-accounting flaw was reported at about $1.5M across four chains. |
| P2 | Admins can revoke or claw back without warning, and recipients cannot see the cancel terms. | An audit of a Starknet vesting manager notes that admins can revoke any schedule and withdraw the undistributed funds. |
| P3 | Lost keys lock vested tokens forever. | Chainalysis estimates that about 20% of all Bitcoin is lost. Inheritance tools exist for wallets, not for vesting positions. |
| P4 | Unlock calendars are off-chain and trust-based, so unlocks surprise holders. | Tokenomist itself tells investors to check unlocks against the original documents. GRVT holders were caught out by a 12-month unlock they did not expect. |
| P5 | Accounting and tax are left to the user. | A payroll accounting guide notes that Sablier and Superfluid move money but do no tax or withholding work. |
| P6 | "Unlocked" and "claimed" happen on different dates, and small claims pile up gas and effort. | Discussed in essays on vesting as an unfinished payment rail. |
| P7 | Teams usually vest in monthly or quarterly steps, and linear-only tools force workarounds. | Streamflow (graded) and Hedgey (periodic) both offer steps. |

## How Driplock answers them

| Feature | Problems |
|---|---|
| Proof of Lock: a chain-served page per asset with locked, vesting, cancelable and actually-held amounts, plus a 12-month unlock calendar | P4 |
| Cancel windows fixed at creation, shown on every stream page and enforced on chain | P2 |
| Backup recipient after a recipient-chosen inactivity window | P3 |
| Exact per-stream accounting with a per-asset escrow ledger, checked against the real balance | P1 |
| Statements with CSV export, with the creation entry pinned | P5 |
| `WithdrawFor` relays: anyone can trigger a payout, and it always goes to the recipient | P6 |
| Stepped schedules with a cliff, in a reusable package | P7 |

## Existing tools

| Product | Chain | Strengths | Gap |
|---|---|---|---|
| Sablier (Lockup, Flow) | EVM | Linear and cliff streams; transferable NFT positions | Needs an off-chain app and indexer. |
| Streamflow | Solana | Linear, cliff, graded and milestone vesting | Contracts are immutable with no clawback, so terms must be set upfront. Needs its own web app. |
| Hedgey | EVM | Linear, periodic and cliff vesting; lockups after vesting | EVM only. |
| Superfluid | EVM | Open-ended payroll streams | Senders lock a deposit buffer, and off-chain liquidators close streams near insolvency. |
| Tokenomist and similar trackers | Off-chain | Unlock calendars for 500+ tokens | The calendar is an off-chain copy that people have to trust. |

## What gno.land makes possible

- **The chain renders the interface.** `Render()` pages are served by gnoweb straight from chain state. Every stream, calendar and statement is a public, verifiable page, with no separate app, indexer or server. On EVM and Solana each of these needs an off-chain service.
- **Importable packages.** `p/schedule` holds no state, so any realm (a DAO, a launchpad, a payroll contract) can import the vesting math.
- **Readable source next to live state.** Anyone can read the realm's code on gnoweb beside the data it renders.

## Out of scope, for now

| Idea | Reason |
|---|---|
| Milestone or approval-based release | Needs an approver and a dispute design. |
| A secondary market for locked positions | Large scope and real regulatory risk. `TransferRecipient` already lets a recipient move a position. |
| Voting with locked tokens | Depends on each token's governance; gno.land has no common standard yet. |
| Price-based unlocks | Needs an oracle; no trusted price feed was found on Onyx. |

## Sources

- Streamflow vs Sablier 2026: https://streamflow.finance/blog/streamflow-vs-sablier-2026
- Streamflow vs Hedgey: https://streamflow.finance/blog/streamflow-vs-hedgey
- Best token distribution platforms in 2026: https://streamflow.finance/blog/best-token-distribution-platforms-in-2026
- UNCX vesting pool exploit: https://cryptobriefing.com/uncx-network-vesting-pool-exploited/
- UNCX share-accounting flaw: https://crypto.news/uncx-exploit-exposes-share-accounting-flaw-behind-loss/
- Hedgey audit (ConsenSys Diligence): https://diligence.consensys.io/audits/2023/06/hedgey-token-lockup-and-vesting-plans
- Superfluid liquidations: https://docs.superfluid.org/docs/protocol/advanced-topics/solvency/liquidations-and-toga
- Streaming payroll accounting guide: https://beancount.io/blog/2026/07/15/streaming-payroll-superfluid-sablier-per-second-wage-expense-guide
- Sablier streaming models: https://blog.sablier.com/overview-token-streaming-models
- Tokenomist unlock calendar glossary: https://www.tokenomist.ai/learn/glossary-term/unlock-calendar
- GRVT unlock reaction: https://cryptobriefing.com/grvt-tge-unlock-schedule-disappointment/
- Vesting as an unfinished payment rail: https://hackernoon.com/vesting-is-cryptos-unfinished-payment-rail
- Crypto inheritance and lost coins: https://fortune.com/crypto/2024/04/11/crypto-bitcoin-lost-inheritance-estate-planning-will
