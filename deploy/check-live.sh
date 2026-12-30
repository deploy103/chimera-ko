#!/bin/bash
# The deployed page in a real browser: deploy/check-live.sh https://host/ [screenshot dir]
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/env.sh
exec bun deploy/check-live.ts "$@"
