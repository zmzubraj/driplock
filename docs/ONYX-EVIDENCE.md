# On-chain evidence

Real transactions on the gno.land Onyx testnet (`onyx-1`) that show Driplock's rules holding on chain. Every hash below was fetched back from the RPC and checked: the block height matches, and the result is a success (or, for the refused call, a recorded failure).

Verify any row yourself:

```bash
curl -s "https://rpc.onyx.testnets.gno.land:443/tx?hash=0x<hash>"
```

The current realm is v4: [`r/g1c4p2…m7s8/driplock/v4`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4). Most of the evidence below was recorded on v2, [`r/g1c4p2…m7s8/driplock/v2`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2); v3 keeps the same escrow, payment and cancel code and adds charts and `DashboardJSON`; v4 adds curve shapes (its transactions are at the end). Raw `gnokey` output for the transactions recorded by [`scripts/evidence-onyx.sh`](../scripts/evidence-onyx.sh) is kept in [`evidence/`](evidence/).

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

## v3 deployment and demo streams (2026-12-07)

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Publishes the v3 realm (on-chain charts and `DashboardJSON`). Gas used 81,936,290. | `addpkg` | 1688054 | [`30e85586b6cf…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x30e85586b6cf631d914cc6cd7e1455f7d1ffc5fef1d1d483da213eb63d8f6f4d) |
| Stream #1: 12 GNOT team grant, monthly steps, 3-month cliff, cancelable only before the cliff. | `CreateCoinStreamFor` | 1688077 | [`589fd031880d…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x589fd031880dc5cfbe0023eecfbf4278ef9e7c7c141504be98293b016e1e7747) |
| Stream #2: 6 GNOT advisor stream, continuous, never cancelable. | `CreateCoinStreamFor` | 1688079 | [`3d6a122b518c…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x3d6a122b518ce913245056971a59c626464bc35f8781a6a02fe7e368630ee060) |
| Stream #3: 2 GNOT over 10 minutes. | `CreateCoinStreamFor` | 1688080 | [`8fd5a2e7cdf0…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x8fd5a2e7cdf0e555f84f09886c24827449f4ba8a0b689079e267cce368967fee) |
| Mints 1,000 DRIP, the free demo token. | `Faucet (dripdemo)` | 1688082 | [`0d5933c4ec14…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x0d5933c4ec1443ca0c063bca6f06b75b94d15e6f6765a554ef0bf59b0fc827bd) |
| Lets the v3 realm pull 400 DRIP. | `Approve (dripdemo)` | 1688084 | [`df11801e5a99…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xdf11801e5a9974aeb2c402ad0c3443c483880eafd18a6a7047775c9ebe9967fa) |
| Stream #4: 400 DRIP, pulled from the approved tokens. | `CreateGRC20StreamFor` | 1688086 | [`f97a7158e2a4…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xf97a7158e2a4ca0d7bcd6b1cc14961e1907949c5fffa3e2bc79c4937f6d86539) |

After these, `DashboardJSON` for the deployer address on v3 lists all four streams, and the lock and statement pages return 200 with a chart.

## Signed in a real wallet on v3 (Adena, 2026-12-07)

These four were sent from the live website (driplock.vercel.app) with an Adena wallet, on the v3 realm. The Withdraw and Cancel clicks came from the My wallet page.

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Pay a team: two streams (0.05 and 0.1 GNOT) opened from one payment of 0.15 GNOT. Streams #5 and #6. | `CreateCoinStreamBatch` | 1690565 | [`4c738210c98d…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x4c738210c98dade4175819062a124479455b8840ce77cfadc8fb523ef52a59cb) |
| A DRIP stream in one transaction with two calls: the realm is approved to pull 10 DRIP, then pulls it and opens stream #7. | `Approve` + `CreateGRC20StreamFor` | 1690574 | [`7be38ffee696…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x7be38ffee6966ca99095c376a06f33a984abb5af7700b09185d4fc92b3348c3d) |
| Recipient withdraws all 2 GNOT of stream #3 from My wallet. The event shows exactly 2,000,000 ugnot. | `Withdraw` | 1690585 | [`0b1c31f23122…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x0b1c31f231227d08f2683cb80d09b9e542f9719783d1345b778e6e5aea85c93f) |
| Sender cancels #6 from My wallet inside its window. 99,895 ugnot returns; the vested 105 ugnot stays claimable. | `Cancel` | 1690591 | [`20ab9fa9bee0…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x20ab9fa9bee03cdac932f440971e3039f590688b88387eaa05b50ed259bbf60f) |

The cancel amounts add up: 99,895 + 105 = 100,000 ugnot. The batch event shows 50,000 and 100,000 ugnot for the two streams, 150,000 in all.

## Signed in a real wallet (Adena, v2, 2026-12-07)

These three were sent from the website's Use it page by an Adena wallet, not by `gnokey`. They are stream #7 on v2: 0.2 GNOT over 864 seconds, cancelable for the whole 864 seconds.

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Opens stream #7 from the website. The `StreamCreated` event carries the exact terms. | `CreateCoinStreamFor` | 1687349 | [`d9f1556a7a84…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xd9f1556a7a84320e502c51770c6c7dc16f5e7b8f3d47dbbb1d5d7f8a154c9c63) |
| Recipient withdraws what had vested so far: 34,259 ugnot. | `Withdraw` | 1687389 | [`87fa2aa1cf63…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x87fa2aa1cf637afcb7414763c5f11c42d39533588001bf55433e5e9063d37731) |
| Sender cancels inside the window. 52,084 ugnot returns at once; the vested 147,916 ugnot stays with the recipient (34,259 already withdrawn, 113,657 still claimable). | `Cancel` | 1687520 | [`b1d13bd9c00b…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xb1d13bd9c00b6eda600ccca39f1be1f477a86d407bb6baca30b7685142d03d73) |

The amounts add up: 34,259 + 113,657 + 52,084 = 200,000 ugnot. Read it on the [stream page](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:7).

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

## Two different accounts on v3 (gnokey, 2026-12-07)

Until now every signed transaction came from the deployer account, so every sender and recipient was the same address. These eight use two accounts: A is the deployer (`g1c4p2…m7s8`) and B is a second key (`g1m6wk…lfl5p`) made for this test. They were sent with `gnokey` by `scripts/evidence-two-accounts.sh`, and the raw output is in `docs/evidence/two-accounts/`.

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| A sends B 2 GNOT so B can pay gas (first attempt; B then had too little for the storage deposit, see note). | `send` | 1691633 | [`897eef7b4e1a…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x897eef7b4e1ac51be3ac147edeefe6db25b5aa06e5b8fe83d2fa3ebe5657bd6c) |
| A sends B 6 GNOT more. | `send` | 1691734 | [`7f92bbcdb5f8…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x7f92bbcdb5f88ffcc164dc2a970d95bd0b1ee4da044eca073373e56f6b5f8538) |
| B (second account) opens stream #8 for A: 0.4 GNOT over 90 seconds. Sender and recipient are different addresses. | `CreateCoinStreamFor` | 1691736 | [`fce1b7003b14…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xfce1b7003b1481cb6716049e95df74a9666f72b993ceca0d38d7f05be8a4541c) |
| A tries to cancel #8. Refused: "only the sender can cancel". A is the recipient, not the sender. | `Cancel` (refused) | 1691737 | [`8f93a3b6f9e2…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x8f93a3b6f9e2f45f73866fdf8254a543396933008fa99c3e07103ee25a198074) |
| B tries to withdraw #8. Refused: "only the recipient can withdraw". B is the sender, not the recipient. | `Withdraw` (refused) | 1691739 | [`050872be95d8…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x050872be95d8d29f92522b8ee09553ab2c5e302914c05bc5637e3e6b73352b4e) |
| A opens stream #9 for B: 0.4 GNOT over 90 seconds. | `CreateCoinStreamFor` | 1691740 | [`10b9c44d736f…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x10b9c44d736fe48377f004242867ca80ab22af63d203a0b9ad697ace7998c25e) |
| A, the recipient, withdraws all 400,000 ugnot of #8. | `Withdraw` | 1691790 | [`d93309faf3f7…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xd93309faf3f73e603a4ea373daf5a5d112f1248fcaa34247ebb0b266918a6e1d) |
| B, the recipient, withdraws all 400,000 ugnot of #9. | `Withdraw` | 1691792 | [`395c396c580e…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x395c396c580e59b746c3b377e3599ff78044aaae7ef09573e3bc75a4813fbe2e) |

A first attempt to create stream #8 failed before reaching a block: B held 2 GNOT, and after the 1 GNOT gas fee and the 0.4 GNOT sent into the stream, nothing was left for the storage deposit (`insufficient coins`). No block was produced and nothing was charged; the raw output is saved as `00-create-S1-failed-insufficient-deposit.txt`.

The two refusals are recorded in blocks, so they have hashes. Both withdrawals paid exactly 400,000 ugnot, the full amount, and each went to the stream's recipient.

## What the new transactions prove

- **Cancel pays out exactly.** Stream #6 held 300,000 ugnot. At the cancel, 86,000 had vested, so 214,000 returned to the sender and 86,000 stays with the recipient. Read it on the [stream page](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:6).
- **Withdrawals pay what has vested.** Stream #5 vested its full 500,000 ugnot over 90 seconds, and the withdrawal paid exactly 500,000. See its [stream page](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:5) and the [statement for the address](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v2:statement/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8).
- **A mistaken `-send` cannot trap coins.** The refused call changed no balance. This closes finding F2 of the [security review](../AUDIT.md).
- **A real wallet works end to end.** The Adena-signed create, withdraw and cancel on stream #7 show the website's buttons produce valid calls, and the amounts reconcile to the ugnot.
- **Recovery is configured on chain.** `SetBackup` emitted `StreamBackupSet` with a 86,400-second silence period.

## What is not shown here

- **A second account in a real wallet.** The two-account run used `gnokey`. The Adena transactions all came from one account, which is also the deployer.
- **The gas of `DashboardJSON`.** A query does not report gas; it answered correctly with four streams.
- **Claiming as a backup.** The shortest silence period is one day and the demo backup is an address nobody can sign for, so `ClaimAsBackup` is not run on chain. It is covered by the tests in `r/driplock/recovery_test.gno`.
- **A cancel after the window closes.** That refusal is covered by the tests too. Stream #6's window has now closed, so the realm will also refuse a second cancel.

Testnet only. The testnet may be reset, in which case these transactions disappear with it.

## v4 curve shapes (gnokey, 2026-12-07)

v4 is published at [`r/g1c4p2…m7s8/driplock/v4`](https://onyx.testnets.gno.land/r/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/v4) (realm address `g13rfsfsghpxvw7fz0e7c8mpmj8u2lhk5z2nmsdy`), on the new [`p/…/driplock/schedule/v2`](https://onyx.testnets.gno.land/p/g1c4p2qq2l7ndqrn7weez9z53x99mtv5rcxhm7s8/driplock/schedule/v2) package. Eight transactions, all successful, each fetched back from the RPC. Raw `gnokey` output: [`evidence/shapes-v4/`](evidence/shapes-v4/), produced by [`scripts/evidence-shapes-v4.sh`](../scripts/evidence-shapes-v4.sh). The timing in the last three rows (about 83 s and about 140 s into the stream) is worked back from the amounts the chain returned, not read from a clock; the amounts themselves are the chain's.

| What it shows | Call | Block | Transaction |
|---|---|---|---|
| Publishes the `p/schedule/v2` package (curve shapes). Gas used 27,994,153. | `addpkg` | 1694082 | [`9307c9f4f3e1…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x9307c9f4f3e14cb66105c1e458c5b48608d38f8c22827aff0d17c0ef50900e55) |
| Publishes the v4 realm. Gas used 168,891,659. | `addpkg` | 1694096 | [`37dcc61b0b1e…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x37dcc61b0b1e291396a82d30faa28474bd3576aa07ede46b6cd15bc36ead270b) |
| Stream #1: 0.4 GNOT in three tranches, 25% at 120 s, 25% at 240 s, 50% at 360 s, sender and recipient the deployer. | `CreateCoinStreamTranches` | 1694146 | [`eec8ec425634…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xeec8ec4256345918c9853480fac5683aa43a8a1892ae214689a2854b923bb378) |
| Stream #2: 0.4 GNOT on an ease-in curve over 300 s, for the second account, cancelable for 300 s. | `CreateCoinStreamShaped` | 1694148 | [`beaea22f43cb…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0xbeaea22f43cb79a85ccb99dafc8e11e87514c35b7196bbf1ff48798042f5b934) |
| Stream #3: 0.4 GNOT on an ease-out curve over 300 s, for the second account, never cancelable. | `CreateCoinStreamShaped` | 1694150 | [`941e49a822c4…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x941e49a822c4b6ae86775434fe60cced6c83b20e765969425f299084b7cb4291) |
| The sender cancels the ease-in stream. The refund is 369,383 ugnot: only 30,617 had vested, about 8% of the total, at about 83 s of 300. A linear stream would have vested about 28% by then. | `Cancel` | 1694170 | [`1e062ced50b3…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x1e062ced50b313a849f5f82d9108512d3586037b5a49fb33adaa7a2ddf1ebebb) |
| The second account withdraws the ease-out stream: 286,222 ugnot, which is about 72% of the total, at about 140 s of 300. A linear stream would have released about 47%. | `Withdraw` | 1694187 | [`5c76efc0333c…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x5c76efc0333c706dc7b3dca471c2d5ee1e313f76766b2c2f5ca384e59324433c) |
| The tranches stream pays exactly 200,000 ugnot, 50% of 0.4 GNOT, once the second tranche is due. | `Withdraw` | 1694216 | [`5e9a299d4e7f…`](https://rpc.onyx.testnets.gno.land:443/tx?hash=0x5e9a299d4e7f12152dfb2a73fe1e82dd5d7c43a53df6ec80ac9b042a8c1c65cd) |
