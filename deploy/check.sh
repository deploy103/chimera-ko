#!/bin/bash
# Types, tests, a production build, and that the engine's source is still the original's.
# Needs bun, and Rust with the wasm32-unknown-unknown target.
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/env.sh
bun run wasm
git diff --exit-code --stat 4d240556 -- crates/chimera crates/chimera-wasm
bun run typecheck
bun test --timeout 30000 tests
bun x --bun vite build
