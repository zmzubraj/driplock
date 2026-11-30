# On-chain evidence

Real transactions on the gno.land Onyx testnet (`onyx-1`) that show Driplock's rules holding on chain. Every hash below was fetched back from the RPC and checked: the block height matches, and the result is a success (or, for the refused call, a recorded failure).

Verify any row yourself:

```bash
curl -s "https://rpc.onyx.testnets.gno.land:443/tx?hash=0x<hash>"
```

The realm: [`r/g1c4p2…m7s8/driplock/v2`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2). Raw `gnokey` output for the transactions recorded by [`scripts/evidence-onyx.sh`](../scripts/evidence-onyx.sh) is kept in [`evidence/`](evidence/).

## Deployment

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Publishes the v2 realm (the version with the security review fixes). | `addpkg` | 1479176 | [`fcf5acbf3e9b…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xfcf5acbf3e9bf833dd37dc1aab1ee007f1443b95b1ae899f028067e06ee9b31b) |

## Streams opened with the demo data (v2)

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Opens a 12 GNOT team grant: monthly steps, 3-month cliff, cancelable only before the cliff. | `CreateCoinStreamFor` | 1479198 | [`0d0102c05ce7…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x0d0102c05ce7ba0b6134daca7dd88ae39842399b2d21c0f2be7c25e81c2be523) |
| Opens a 6 GNOT advisor stream: continuous, never cancelable. | `CreateCoinStreamFor` | 1479200 | [`97da88d7b5a8…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x97da88d7b5a844e719f2cdf12f8ae6d9be901f508c156b5294e557d91f747fbf) |
| Opens a 2 GNOT stream over 10 minutes. | `CreateCoinStreamFor` | 1479202 | [`76ae0ad46db7…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x76ae0ad46db78c5050dfd98a73337906d01ddb700cbe5423862085e9454ee2da) |
| Mints 1,000 DRIP, the free demo token. | `Faucet (dripdemo)` | 1479204 | [`a3c9855e1261…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xa3c9855e126113e9020e0f07090afd077b8bbd8cc16b3eba0062d517820021da) |
| Lets the Driplock v2 realm pull 400 DRIP. | `Approve (dripdemo)` | 1479206 | [`df4d67574d55…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xdf4d67574d55ad5e446f8e52ea79bb47c86772346cf1d9b1be8810d968a2e555) |
| Opens a 400 DRIP stream by pulling the approved tokens. | `CreateGRC20StreamFor` | 1479208 | [`c0c940a28228…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xc0c940a28228ffa46159053dab99472737d8f520845ec7ff4365bfc9cdefeeba) |

## New transactions recorded for this document (v2)

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Stream #5: 0.5 GNOT over 90 seconds, never cancelable. The `StreamCreated` event carries the exact terms. | `CreateCoinStreamFor` | 1529402 | [`f2ac3b481342…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xf2ac3b4813429b160e24a1233a6c726aa6b3867302898da389647cb1b273ee13) |
| Stream #6: 0.3 GNOT over 10 minutes, cancelable for the whole 10 minutes. | `CreateCoinStreamFor` | 1529407 | [`ff7753957eb6…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xff7753957eb67f38573e575504727ae3630ec914b18de3d2d9afb6c1f4cb408f) |
| Sender cancels #6 inside its window. The unvested 0.214 GNOT returns at once; the vested 0.086 GNOT stays claimable by the recipient. | `Cancel` | 1529456 | [`3d70945203ed…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x3d70945203ed0815abc799435ab53ac00cd37cf7a3454d80389fdd6783b07a83) |
| Recipient names a backup for #5 with a 1-day silence period (an address nobody holds a key for). | `SetBackup` | 1529458 | [`d6bc14e4f45c…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xd6bc14e4f45cfdb59b41924d03a15546f900cd5f40b4a4b5fe13ba0c4357bdd2) |
| `Withdraw` called with 1000ugnot attached. The realm refuses with `this function does not take coins; do not use -send`. The failed call is recorded on chain, so the coins stay with the caller. | `Withdraw + -send (failed)` | 1529460 | [`5f2ce50742e6…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x5f2ce50742e601ab2bee98b7ba5c49edeedfdcae016b8001ba31c4746e98f33a) |
| Recipient withdraws all 0.5 GNOT of #5 after it fully vested. The `StreamWithdrawn` event shows the exact amount. | `Withdraw` | 1529465 | [`f52a2cd34acb…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xf52a2cd34acb0ae58e3bab0afe6fdc375f144dc635a46c137486e10c668bae8d) |

## Shown in the demo video (v1)

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| The withdrawal shown in the demo video, on the v1 realm. | `Withdraw (v1)` | 1478541 | [`caa7bab6b7f4…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xcaa7bab6b7f414468ade03a042a1bca4256a5484721801aa0d64f8537cd22226) |

## What the new transactions prove

- **Cancel pays out exactly.** Stream #6 held 300,000 ugnot. At the cancel, 86,000 had vested, so 214,000 returned to the sender and 86,000 stays with the recipient. Read it on the [stream page](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:6).
- **Withdrawals pay what has vested.** Stream #5 vested its full 500,000 ugnot over 90 seconds, and the withdrawal paid exactly 500,000. See its [stream page](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:5) and the [statement for the address](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:statement/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8).
- **A mistaken `-send` cannot trap coins.** The refused call changed no balance. This closes finding F2 of the [security review](../AUDIT.md).
- **Recovery is configured on chain.** `SetBackup` emitted `StreamBackupSet` with a 86,400-second silence period.

## What is not shown here

- **Claiming as a backup.** The shortest silence period is one day and the demo backup is an address nobody can sign for, so `ClaimAsBackup` is not run on chain. It is covered by the tests in `r/driplock/recovery_test.gno`.
- **A cancel after the window closes.** That refusal is covered by the tests too. Stream #6's window has now closed, so the realm will also refuse a second cancel.

Testnet only. The testnet may be reset, in which case these transactions disappear with it.
