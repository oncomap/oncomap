#!/usr/bin/env bash
# Build only the reviewed public Atlas inventory with the Python standard library.
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -B atlas/assemble.py "$@"
