#!/usr/bin/env bash
# Records real transactions on the Onyx testnet as evidence that Driplock's
# rules hold on chain. Each step's raw gnokey output is saved under
# docs/evidence/, and docs/ONYX-EVIDENCE.md links the resulting hashes.
#
# Usage: [REALM=driplock/v2] scripts/evidence-onyx.sh <your g1 address> <gnokey key name>
#        DRY=1 scripts/evidence-onyx.sh ...   prints the commands and sends nothing
#
# gnokey asks for the key's password once per transaction (six in total);
# this script never reads or stores it. Testnet only.
#
# Steps:
#   1  create stream B (0.5 GNOT over 90 s, never cancelable)
#   2  set a backup on B (an address nobody holds a key for)
#   3  Withdraw on B with coins attached: the chain must refuse it (the failed
#      transaction is recorded on chain, so it has a hash)
#   4  create stream A (0.3 GNOT, cancelable for 10 minutes)
#   5  cancel A: the unvested part returns at once
#   6  withdraw B after it has fully vested
set -uo pipefail

ADDR="${1:-}"; KEY="${2:-}"
REALM="${REALM:-driplock/v2}"
if [[ ! "$ADDR" =~ ^g1[02-9ac-hj-np-z]{38}$ || -z "$KEY" ]]; then
  echo "usage: $0 <g1 address> <gnokey key name>" >&2
  exit 1
fi

REMOTE="https://rpc.onyx.testnets.gno.land:443"
PKG="gno.land/r/$ADDR/$REALM"
# Derived from a hash, so it is a valid address that no key controls: the
# recovery demo cannot be taken over by anyone.
BACKUP="g1lk0zk04y7n5edjewunjwdvy8h8nhnx22j7mmc3"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/docs/evidence"
mkdir -p "$OUT"

STEP=0
# Extra gnokey flags for the next call only (set before a call, cleared by it).
CALL_FLAGS=()
CALL_NO=""
# call <name> <send or ""> <func> <args...>; the output goes to $OUT/<NN>-<name>.txt
call() {
  local name="$1" send="$2" fn="$3"; shift 3
  local args=(); local a; for a in "$@"; do args+=(-args "$a"); done
  local sendflag=(); [[ -n "$send" ]] && sendflag=(-send "$send")
  STEP=$((STEP + 1))
  local no="${CALL_NO:-$STEP}"; CALL_NO=""
  local file; file=$(printf "%s/%02d-%s.txt" "$OUT" "$no" "$name")
  echo
  echo "== [$no] $fn ($name): gnokey will ask for your password"
  if [[ -n "${DRY:-}" ]]; then
    echo "gnokey maketx call -pkgpath $PKG -func $fn ${args[*]} ${sendflag[*]:-} ..."
    return 0
  fi
  gnokey maketx call -pkgpath "$PKG" -func "$fn" ${args[@]+"${args[@]}"} ${sendflag[@]+"${sendflag[@]}"} \
    -gas-fee 1000000ugnot -gas-wanted 50000000 -max-deposit 5000000ugnot \
    ${CALL_FLAGS[@]+"${CALL_FLAGS[@]}"} \
    -broadcast -chainid onyx-1 -remote "$REMOTE" "$KEY" 2>&1 | tee "$file"
  local rc="${PIPESTATUS[0]}"
  CALL_FLAGS=()
  return "$rc"
}

# The id of the stream a create call opened, read from its saved output.
created_id() {
  if [[ -n "${DRY:-}" ]]; then echo 0; return; fi
  grep -o '([0-9]* uint64)' "$1" | head -1 | sed -E 's/^\(([0-9]+) uint64\)$/\1/'
}

# Resume after a partial run: RESUME_B=<id> RESUME_A=<id> redoes steps 2, 3, 5
# and 6 for streams that already exist (the cancel first, since its window is
# the only thing that runs out).
if [[ -n "${RESUME_B:-}" && -n "${RESUME_A:-}" ]]; then
  B_ID="$RESUME_B"; A_ID="$RESUME_A"
  CALL_NO=5; call cancel-A "" Cancel "$A_ID"
  CALL_NO=2; call set-backup "" SetBackup "$B_ID" "$BACKUP" 86400
  CALL_FLAGS=(-simulate skip)
  CALL_NO=3; call refused-stray-send "1000ugnot" Withdraw "$B_ID" || echo "(refused, as expected)"
  CALL_NO=6; call withdraw-B "" Withdraw "$B_ID"
  echo; echo "Done. Streams: B=#$B_ID (withdrawn), A=#$A_ID (canceled)."
  exit 0
fi

call create-B "500000ugnot" CreateCoinStreamFor "$ADDR" 0 90 0 0
B_START=$(date +%s)
B_ID=$(created_id "$OUT/01-create-B.txt")
[[ -n "$B_ID" ]] || { echo "Could not read stream B's id from $OUT/01-create-B.txt" >&2; exit 1; }
echo "Stream B is #$B_ID"

call set-backup "" SetBackup "$B_ID" "$BACKUP" 86400
# -simulate skip sends it to the chain anyway, so the refusal is recorded in a
# block with a hash (gnokey would otherwise stop after a failed simulation).
CALL_FLAGS=(-simulate skip)
call refused-stray-send "1000ugnot" Withdraw "$B_ID" || echo "(refused, as expected)"
call create-A "300000ugnot" CreateCoinStreamFor "$ADDR" 0 600 0 600
A_ID=$(created_id "$OUT/04-create-A.txt")
[[ -n "$A_ID" ]] || { echo "Could not read stream A's id" >&2; exit 1; }
call cancel-A "" Cancel "$A_ID"

# Wait until B is fully vested (90 s after it was created, plus a margin).
WAIT=$(( B_START + 100 - $(date +%s) ))
if [[ -z "${DRY:-}" && $WAIT -gt 0 ]]; then echo; echo "Waiting ${WAIT}s so stream B finishes vesting..."; sleep "$WAIT"; fi
call withdraw-B "" Withdraw "$B_ID"

echo
echo "Done. Streams: B=#$B_ID (withdrawn), A=#$A_ID (canceled)."
echo "Tell Claude; it will read $OUT and write docs/ONYX-EVIDENCE.md."
