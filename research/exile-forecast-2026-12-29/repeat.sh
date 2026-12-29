#!/bin/sh
# Take the games Lab lock separately around each block.
set -eu
study=$(CDPATH='' cd "$(dirname "$0")" && pwd -P)
run=$(CDPATH='' cd "$1" && pwd -P)
block=$2
cd "$run"
unset HF_AB_ARM EXILE NODE_OPTIONS
verify() {
  node "$study/fixture.mjs" verify "$run"
  node "$study/bundle.mjs" verify "$run"
}
verify
case "$block" in
  first)
    test ! -e reverse
    node "$study/results.mjs" >/dev/null
    ;;
  reverse)
    node "$study/results.mjs" "$run" first >/dev/null
    ;;
  *) echo 'Usage: repeat.sh RUN-DIR first|reverse' >&2; exit 2 ;;
esac
# Do not resume a partial measurement.
mkdir "$block"
stamp() { printf '%s\t%s\n' "$1" "$(date -u '+%Y-%m-%dT%H:%M:%SZ')" >>"$block/utc.tsv"; }
for n in 6 1; do
  case "$block-$n" in
    first-6|reverse-1) order=ABBA ;;
    *) order=BAAB ;;
  esac
  stamp "$n"
  env SEATS="$n" ORDER="$order" WARM_TICKS=155 WARMUPS=3 MODE=road \
    node "$study/paired.mjs" 6000 87201 1 11 >"$block/$n.ndjson" 2>"$block/$n.log"
done
stamp end
verify
if [ "$block" = first ]; then
  node "$study/results.mjs" "$run" first
else
  node "$study/results.mjs" "$run"
fi
