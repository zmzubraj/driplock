# Driplock specification (v2, with the v4 additions marked)

The rules the realm enforces and the invariants the test suite checks. The function list is in the [README](../README.md).

## Parts

| Part | Path (local placeholder namespace `zdev`) | Role |
|---|---|---|
| Schedule package | `gno.land/p/zdev/driplock/schedule` | Pure math, linear and stepped. No state. Reusable by any realm. Used by v2 and v3. |
| Schedule v2 package | `gno.land/p/zdev/driplock/schedule/v2` | The same rules plus curve shapes (ease-in, ease-out, tranches). Used by v4. |
| Driplock realm | `gno.land/r/zdev/driplock` | Escrow, streams, cancel windows, recovery, Proof of Lock, statements, pages, read APIs. |
| Demo token | `gno.land/r/zdev/dripdemo` | A free GRC20 (DRIP) with an hourly faucet. |

At deploy time `zdev` is replaced with the deployer's own address namespace, because Onyx only lets an account deploy under its own address or a registered name.

## Schedule rules

- **Inputs:** `total`, `start`, `cliff`, `end`, `period`, all `int64`, with times in Unix seconds.
- **Valid when:**
  - `total > 0`;
  - `start >= 0`;
  - `start <= cliff <= end` and `start < end`;
  - `end - start <= 50 years`;
  - `period` is 0 (continuous) or between 1 and `end - start`.
- **`VestedAt(t)`:**
  - `0` when `t < cliff`.
  - `total` when `t >= end`.
  - Otherwise `floor(total * e / (end - start))`, where `e = t - start`, rounded down to a whole number of periods when `period > 0`. This is computed without overflow as `q*e + (r*e)/d`.
- **At the cliff,** everything accrued since `start` unlocks at once.
- **Curve shapes (schedule v2, used by realm v4).** `Shape` is linear (above), ease-in, ease-out or tranches. With `e = t - start` and `d = end - start`, and with `e` rounded down to whole steps first when `period > 0`:
  - ease-in: `floor(total * e^2 / d^2)`, slow start and fast finish;
  - ease-out: `total - ceil(total * (d - e)^2 / d^2)`, fast start and slow finish;
  - tranches: up to 24 payouts. `offsets` (seconds after `start`) rise strictly and end at `d`. `shares` are basis points, positive, adding up to 10000. Tranche `i` makes `floor(total * cumulativeShare_i / 10000)` vested from its offset on. A tranche schedule has no `period`.
  - The squares use 128-bit multiplication (`math/bits`), so there is no overflow up to the 50-year limit. All three curves are monotone, give `0` before `start` and `total` at `end`, and the cliff rule still applies: everything accrued by the cliff unlocks at once.
- **`ReleasedBetween(a, b)`** is `VestedAt(b) - VestedAt(a)`.
- **`NextUnlockAfter(t)`** is the earliest time after `t` with a larger vested amount, found by binary search.

## Realm rules

| Rule | Detail |
|---|---|
| Create | Coin streams need a direct user call (`IsUserCall` plus `OriginSend`) carrying exactly one coin. GRC20 streams pull an exact amount from an allowance. `start = 0` means now and `cliff = 0` means no cliff. `end` must be in the future. |
| Cancel window | `cancelUntil = 0` means never cancelable. Otherwise it must be after now and no later than `end`. Cancel works only while `now < cancelUntil`, the stream is not canceled, and it is not fully vested. Cancel refunds `total - VestedAt(now)`. |
| Curve shapes (v4) | `CreateCoinStreamShaped` and `CreateGRC20StreamShaped` take `"linear"`, `"ease-in"` or `"ease-out"`. `CreateCoinStreamTranches` and `CreateGRC20StreamTranches` take comma-separated `offsets` and `shares` lists. The shape is fixed at creation and reported in `StreamInfo.Shape`, `DashboardJSON` and the `StreamCreated` event. Cancel refunds `total - VestedAt(now)`, so it follows the curve. |
| Withdraw | The recipient (or anyone through `WithdrawFor`) pays `VestedAt(effective now) - withdrawn` to the recipient. Effective now is the cancel time for canceled streams. |
| Transfer | Only the recipient. It clears any backup. |
| Recovery | The recipient sets a backup and an inactivity window (1 day to 10 years). Only the recipient's `Withdraw`, `Ping` and `SetBackup` count as activity. The backup may claim when `now >= lastActive + inactivity`. |
| Batch | At most 50 entries. The amounts must add up exactly to the coin sent. Every entry is validated before any stream is stored. |
| Payments | Only the create functions for coin streams accept `-send`. Every other function refuses attached coins on a direct user call, so a mistaken deposit reverts instead of being trapped. |
| History | Each stream keeps its creation entry plus its newest 63 events and counts what it trimmed. Statements read the 100 most recent streams of an address, at most 2,000 events, and print 500 rows per page. |
| Proof of Lock | Reads at most 500 live streams per asset. "Live" means still holding funds: a stream leaves the live index once `withdrawn + refunded == total`. Independently of that cap, it compares the escrow ledger with the realm's real bank or token balance. |

## Invariants (tested)

1. For every stream, `withdrawn + refunded <= total`, at all times.
2. `withdrawn` never decreases. A withdraw never pays more than `VestedAt(effectiveNow) - withdrawn`, and always pays the recipient.
3. After a cancel, `withdrawn + refunded` reaches exactly `total` once the recipient withdraws the rest.
4. Per asset, the escrow ledger equals the sum over live streams of (unvested + claimable), and the realm's real balance covers the ledger. Proof of Lock shows "Reconciled" only when both hold.
5. Identity always comes from `cur.Previous().Address()`, never from an argument.
6. Cancel is impossible outside the window fixed at creation.
7. A relayer cannot reset the recovery timer, and an old owner's backup has no power after a transfer.
8. State is written before any transfer, and batches are validated before any write.
9. Render never echoes raw path input, escapes user-supplied values, caps every loop, and makes CSV cells inert in spreadsheets.
10. A stream's creation entry can never be dropped from its history.

## Known limits

- A GRC20 token's own admin realm controls its ledger and could burn escrowed balances. Proof of Lock then shows a warning instead of "Reconciled". This cannot affect other tokens.
- Past 500 live streams of one asset, Proof of Lock stops itemizing streams; the balance check still runs. See [AUDIT.md](../AUDIT.md), F5.
- No top-up and no milestone-based release.
