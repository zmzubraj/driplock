#!/usr/bin/env bash
# Records real transactions for the v4 curve shapes on the Onyx testnet.
# Raw gnokey output goes to docs/evidence/shapes-v4/.
#
# Usage: [REALM=driplock/v4] scripts/evidence-shapes-v4.sh \
#          <deployer g1 address> <deployer key name> <second key name>
#        DRY=1 scripts/evidence-shapes-v4.sh ...   prints the commands, sends nothing
#
# A = deployer account, B = second account (it needs about 2 GNOT left for gas).
# gnokey asks for the right key's password before every transaction (six);
# this script never reads or stores a password.
#
#   1  A opens a tranches stream for A: 0.4 GNOT, 25% at 120 s, 25% at 240 s, 50% at 360 s
#   2  A opens an ease-in stream for B: 0.4 GNOT over 300 s, cancelable for 300 s
#   3  A opens an ease-out stream for B: 0.4 GNOT over 300 s, never cancelable
#   4  A cancels the ease-in stream about 70 s in: the refund follows the curve
#   5  B withdraws the ease-out stream about 130 s in: more than linear would give
#   6  A withdraws the tranches stream between 240 s and 360 s: exactly 50%
set -uo pipefail

ADDR_A="${1:-}"; KEY_A="${2:-}"; KEY_B="${3:-}"
REALM="${REALM:-driplock/v4}"
if [[ ! "$ADDR_A" =~ ^g1[02-9ac-hj-np-z]{38}$ || -z "$KEY_A" || -z "$KEY_B" ]]; then
  echo "usage: $0 <deployer g1 address> <deployer key name> <second key name>" >&2
  exit 1
fi

REMOTE="https://rpc.onyx.testnets.gno.land:443"
PKG="gno.land/r/$ADDR_A/$REALM"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/evidence/shapes-v4"
mkdir -p "$OUT"

if [[ -n "${DRY:-}" ]]; then
  ADDR_B="g1dryrundryrundryrundryrundryrundryrundr"
else
  ADDR_B=$(gnokey list 2>/dev/null | grep -E "^[0-9]+\. $KEY_B " | grep -o 'addr: g1[0-9a-z]*' | head -1 | sed 's/addr: //')
  if [[ ! "$ADDR_B" =~ ^g1[02-9ac-hj-np-z]{38}$ || "$ADDR_B" == "$ADDR_A" ]]; then
    echo "Need a second key '$KEY_B' with a different address (gnokey list)." >&2
    exit 1
  fi
fi
echo "A = $ADDR_A"; echo "B = $ADDR_B"

STEP=0
call() {
  local key="$1" name="$2" send="$3" fn="$4"; shift 4
  local args=(); local a; for a in "$@"; do args+=(-args "$a"); done
  local sendflag=(); [[ -n "$send" ]] && sendflag=(-send "$send")
  STEP=$((STEP + 1))
  local file; file=$(printf "%s/%02d-%s.txt" "$OUT" "$STEP" "$name")
  echo; echo "== [$STEP] $fn as $key ($name): gnokey will ask for $key's password"
  if [[ -n "${DRY:-}" ]]; then
    echo "gnokey maketx call -pkgpath $PKG -func $fn ${args[*]:-} ${sendflag[*]:-} ... $key"
    return 0
  fi
  gnokey maketx call -pkgpath "$PKG" -func "$fn" ${args[@]+"${args[@]}"} ${sendflag[@]+"${sendflag[@]}"} \
    -gas-fee 1000000ugnot -gas-wanted 50000000 -max-deposit 5000000ugnot \
    -broadcast -chainid onyx-1 -remote "$REMOTE" "$key" 2>&1 | tee "$file"
  return "${PIPESTATUS[0]}"
}
created_id() {
  if [[ -n "${DRY:-}" ]]; then echo 0; return; fi
  grep -o '([0-9]* uint64)' "$1" | head -1 | sed -E 's/^\(([0-9]+) uint64\)$/\1/'
}
wait_until() { # wait_until <epoch seconds>
  [[ -n "${DRY:-}" ]] && return 0
  local t="$1" now; now=$(date +%s)
  while (( now < t )); do printf "\rwaiting %3ds " $((t - now)); sleep 2; now=$(date +%s); done; echo
}

call "$KEY_A" create-tranches "400000ugnot" CreateCoinStreamTranches "$ADDR_A" "120,240,360" "2500,2500,5000" 0 0 || exit 1
T0=$(date +%s); T=$(created_id "$OUT/$(printf '%02d' "$STEP")-create-tranches.txt")
call "$KEY_A" create-ease-in "400000ugnot" CreateCoinStreamShaped "$ADDR_B" ease-in 0 300 0 300 || exit 1
I0=$(date +%s); I=$(created_id "$OUT/$(printf '%02d' "$STEP")-create-ease-in.txt")
call "$KEY_A" create-ease-out "400000ugnot" CreateCoinStreamShaped "$ADDR_B" ease-out 0 300 0 0 || exit 1
O0=$(date +%s); O=$(created_id "$OUT/$(printf '%02d' "$STEP")-create-ease-out.txt")
echo "tranches #$T  ease-in #$I  ease-out #$O"

wait_until $((I0 + 70))
call "$KEY_A" cancel-ease-in "" Cancel "$I"
wait_until $((O0 + 130))
call "$KEY_B" withdraw-ease-out "" Withdraw "$O"
wait_until $((T0 + 250))
call "$KEY_A" withdraw-tranches "" Withdraw "$T"
echo; echo "Done. Output is in $OUT"
