#!/usr/bin/env bash
# Records transactions between TWO different accounts on the Onyx testnet, so
# the evidence shows a sender and a recipient who are not the same address.
# Raw gnokey output goes to docs/evidence/two-accounts/.
#
# Usage: [REALM=driplock/v3] scripts/evidence-two-accounts.sh \
#          <deployer g1 address> <deployer key name> <second key name>
#        DRY=1 scripts/evidence-two-accounts.sh ...   prints the commands, sends nothing
#
# Before running: create the second key yourself in a terminal
#   gnokey add driplock-second
# and keep its mnemonic private. This script reads only the key's public
# address (gnokey list) and never sees or stores a password; gnokey asks for the
# right key's password before every transaction (seven in total).
#
# Steps (A = deployer account, B = second account):
#   1  A sends B 6 GNOT (FUND_UGNOT) so B can pay the 1 GNOT gas fee and storage deposits
#      (2 GNOT was too little: the first run failed at step 2 with an insufficient-coins
#      storage deposit error)
#   2  B creates stream S1 for A (0.4 GNOT, 90 s, never cancelable)
#   3  A tries to cancel S1: refused, A is not the sender
#   4  B tries to withdraw S1: refused, B is not the recipient
#   5  A creates stream S2 for B (0.4 GNOT, 90 s, never cancelable)
#   6  A withdraws S1 after it has vested (recipient differs from sender)
#   7  B withdraws S2 after it has vested
set -uo pipefail

ADDR_A="${1:-}"; KEY_A="${2:-}"; KEY_B="${3:-}"
REALM="${REALM:-driplock/v3}"
if [[ ! "$ADDR_A" =~ ^g1[02-9ac-hj-np-z]{38}$ || -z "$KEY_A" || -z "$KEY_B" ]]; then
  echo "usage: $0 <deployer g1 address> <deployer key name> <second key name>" >&2
  exit 1
fi

REMOTE="https://rpc.onyx.testnets.gno.land:443"
PKG="gno.land/r/$ADDR_A/$REALM"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/evidence/two-accounts"
mkdir -p "$OUT"

# The second account's public address, read from the local keybase (no password).
if [[ -n "${DRY:-}" ]]; then
  ADDR_B="g1dryrundryrundryrundryrundryrundryrundr"
else
  ADDR_B=$(gnokey list 2>/dev/null | grep -E "^[0-9]+\. $KEY_B " | grep -o 'addr: g1[0-9a-z]*' | head -1 | sed 's/addr: //')
  if [[ ! "$ADDR_B" =~ ^g1[02-9ac-hj-np-z]{38}$ ]]; then
    echo "Could not find key '$KEY_B' in gnokey list. Create it first: gnokey add $KEY_B" >&2
    exit 1
  fi
  if [[ "$ADDR_B" == "$ADDR_A" ]]; then echo "The second key must be a different address." >&2; exit 1; fi
fi
echo "A (deployer) = $ADDR_A"
echo "B (second)   = $ADDR_B"

STEP=0
# call <key> <name> <send or ""> <func> <args...>; output goes to $OUT/<NN>-<name>.txt
# Set CALL_FLAGS before a call to pass extra gnokey flags to that call only.
CALL_FLAGS=()
call() {
  local key="$1" name="$2" send="$3" fn="$4"; shift 4
  local args=(); local a; for a in "$@"; do args+=(-args "$a"); done
  local sendflag=(); [[ -n "$send" ]] && sendflag=(-send "$send")
  STEP=$((STEP + 1))
  local file; file=$(printf "%s/%02d-%s.txt" "$OUT" "$STEP" "$name")
  echo
  echo "== [$STEP] $fn as $key ($name): gnokey will ask for $key's password"
  if [[ -n "${DRY:-}" ]]; then
    echo "gnokey maketx call -pkgpath $PKG -func $fn ${args[*]:-} ${sendflag[*]:-} ... $key"
    CALL_FLAGS=()
    return 0
  fi
  gnokey maketx call -pkgpath "$PKG" -func "$fn" ${args[@]+"${args[@]}"} ${sendflag[@]+"${sendflag[@]}"} \
    -gas-fee 1000000ugnot -gas-wanted 50000000 -max-deposit 5000000ugnot \
    ${CALL_FLAGS[@]+"${CALL_FLAGS[@]}"} \
    -broadcast -chainid onyx-1 -remote "$REMOTE" "$key" 2>&1 | tee "$file"
  local rc="${PIPESTATUS[0]}"
  CALL_FLAGS=()
  return "$rc"
}

created_id() {
  if [[ -n "${DRY:-}" ]]; then echo 0; return; fi
  grep -o '([0-9]* uint64)' "$1" | head -1 | sed -E 's/^\(([0-9]+) uint64\)$/\1/'
}

# 1. fund B
STEP=$((STEP + 1))
FUND_FILE=$(printf "%s/%02d-fund-B.txt" "$OUT" "$STEP")
FUND="${FUND_UGNOT:-6000000}"
echo; echo "== [$STEP] send $FUND ugnot from A to B: gnokey will ask for $KEY_A's password"
if [[ -n "${DRY:-}" ]]; then
  echo "gnokey maketx send -send ${FUND}ugnot -to $ADDR_B ... $KEY_A"
else
  gnokey maketx send -send "${FUND}ugnot" -to "$ADDR_B" \
    -gas-fee 1000000ugnot -gas-wanted 10000000 \
    -broadcast -chainid onyx-1 -remote "$REMOTE" "$KEY_A" 2>&1 | tee "$FUND_FILE"
  [[ "${PIPESTATUS[0]}" == "0" ]] || { echo "Funding failed; stopping." >&2; exit 1; }
fi

# 2. B creates S1 for A
call "$KEY_B" create-S1-B-to-A "400000ugnot" CreateCoinStreamFor "$ADDR_A" 0 90 0 0
S1_START=$(date +%s)
S1=$(created_id "$OUT/$(printf '%02d' "$STEP")-create-S1-B-to-A.txt")
[[ -n "$S1" ]] || { echo "Could not read S1's id" >&2; exit 1; }
echo "S1 is #$S1"

# 3 and 4. refusals, sent anyway (-simulate skip) so each has a hash
CALL_FLAGS=(-simulate skip)
call "$KEY_A" refused-cancel-by-non-sender "" Cancel "$S1" || echo "(refused, as expected)"
CALL_FLAGS=(-simulate skip)
call "$KEY_B" refused-withdraw-by-non-recipient "" Withdraw "$S1" || echo "(refused, as expected)"

# 5. A creates S2 for B
call "$KEY_A" create-S2-A-to-B "400000ugnot" CreateCoinStreamFor "$ADDR_B" 0 90 0 0
S2_START=$(date +%s)
S2=$(created_id "$OUT/$(printf '%02d' "$STEP")-create-S2-A-to-B.txt")
[[ -n "$S2" ]] || { echo "Could not read S2's id" >&2; exit 1; }
echo "S2 is #$S2"

# wait until both are fully vested (90 s plus a margin after the later start)
WAIT=$(( S2_START + 100 - $(date +%s) ))
if [[ -z "${DRY:-}" && $WAIT -gt 0 ]]; then echo; echo "Waiting ${WAIT}s so both streams finish vesting..."; sleep "$WAIT"; fi

# 6 and 7. the real recipients withdraw
call "$KEY_A" withdraw-S1-by-A "" Withdraw "$S1"
call "$KEY_B" withdraw-S2-by-B "" Withdraw "$S2"

echo
echo "Done. S1=#$S1 (B to A, withdrawn by A), S2=#$S2 (A to B, withdrawn by B)."
echo "Tell Claude; it will read $OUT, check the hashes against the chain and update docs/ONYX-EVIDENCE.md."
