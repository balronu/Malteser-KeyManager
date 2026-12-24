#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node_bin=${KM_NODE:-node}
: "${KM_PHP:=php}" "${KM_PDFTOPPM:=pdftoppm}" "${KM_PDFTOTEXT:=pdftotext}"
export KM_PHP KM_PDFTOPPM KM_PDFTOTEXT
for file in js/*.mjs terminal/*.mjs sw.js terminal/sw.js; do "$node_bin" --check "$file"; done
for file in ./*.php; do "$KM_PHP" -n -l "$file"; done
"$KM_PHP" -n tests/kleverkey-groups.php
"$KM_PHP" -n tests/booking-security.php
exec "$node_bin" --test "$@" tests/*.test.mjs
