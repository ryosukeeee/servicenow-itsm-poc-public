#!/usr/bin/env bash
set -eu
source scripts/sdk-env.sh
if grep -q x_demo_itops now.config.json; then echo "Initialize your scope before deploying" >&2; exit 1; fi
exec node_modules/.bin/now-sdk install --no-update-check
