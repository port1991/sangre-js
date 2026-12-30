#!/bin/sh
# Runs the hand-written parse corpus and prints pass/fail counts.
# Usage: tools/corpus.sh   (Blood 0.0.26 on PATH, or set BLOOD=/path/to/blood)
set -eu
cd "$(dirname "$0")/.."
BLOOD=${BLOOD:-blood}
command -v "$BLOOD" >/dev/null 2>&1 || BLOOD="$HOME/.blood/toolchains/v0.0.26/blood"
out=$("$BLOOD" test -k "corpus parse" --show-output 2>&1 || true)
printf '%s\n' "$out" | grep -E '^(PASS|FAIL|  expected|  got)' || true
printf '%s\n' "$out" | grep -E '^corpus/parse:' || { printf '%s\n' "$out"; exit 1; }
printf '%s\n' "$out" | grep -q ' 0 failed' 
