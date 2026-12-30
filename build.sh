#!/bin/sh
set -eu
cd "$(dirname "$0")/motor"
export BLOOD_CC="$PWD/../tools/clang" ZIG_GLOBAL_CACHE_DIR=/tmp/aedovox-zig
export BLOOD_WASM_LD="$PWD/../tools/wasm-ld"
../tools/blood check
../tools/blood test --engine vm
../tools/blood build motor.root --target wasm32-unknown-unknown --emit cdylib --release -o ../motor.wasm
