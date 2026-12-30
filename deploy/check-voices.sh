#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/env.sh
exec bun deploy/check-voices.ts
