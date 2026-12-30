#!/bin/sh
set -eu
cd "$(dirname "$0")"
for py in python3.13 python3.12 python3.11 python3; do
  if command -v "$py" >/dev/null 2>&1; then exec "$py" start.py; fi
done
echo "Instalá Python 3.11, 3.12 o 3.13 y volvé a abrir Aedovox."
exit 1
