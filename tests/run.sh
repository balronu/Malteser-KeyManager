#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
node_bin=/home/codex/projects/codex-control-deck/.runtime/bin/node
runtime="$(readlink -f ../4.0-dev/.dev)"
export LD_LIBRARY_PATH="$runtime/sys/usr/lib/x86_64-linux-gnu:$runtime/sys/usr/lib/x86_64-linux-gnu/pulseaudio"
export KM_PDFTOPPM="$runtime/sys/usr/bin/pdftoppm"
export KM_PDFTOTEXT="$runtime/sys/usr/bin/pdftotext"
export KM_PHP="$runtime/sys/usr/bin/php8.4"
export KM_CHROMIUM="$runtime/sys/usr/lib/chromium/chromium-headless-shell"
export KM_PLAYWRIGHT=/home/codex/projects/codex-control-deck/node_modules/playwright
export FONTCONFIG_FILE="$runtime/fonts.conf"
if [ "${KM_ENGINE:-chromium}" = webkit ]; then
  export GST_PLUGIN_SYSTEM_PATH_1_0="$runtime/sys/usr/lib/x86_64-linux-gnu/gstreamer-1.0"
  export PLAYWRIGHT_BROWSERS_PATH="$runtime/playwright"
  export PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS=1
  export LIBGL_ALWAYS_SOFTWARE=1 EGL_PLATFORM=surfaceless
  export LIBGL_DRIVERS_PATH="$runtime/sys/usr/lib/x86_64-linux-gnu/dri"
  export __EGL_VENDOR_LIBRARY_FILENAMES="$runtime/sys/usr/share/glvnd/egl_vendor.d/50_mesa.json"
fi
for file in js/*.mjs terminal/*.mjs sw.js terminal/sw.js; do "$node_bin" --check "$file"; done
for file in ./*.php; do "$KM_PHP" -n -l "$file"; done
"$KM_PHP" -n tests/kleverkey-groups.php
exec "$node_bin" --test "$@" tests/*.test.mjs
