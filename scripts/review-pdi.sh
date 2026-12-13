#!/usr/bin/env bash
# Import the scoped app into a disposable copy. Never deploy or stage the import.
set -eu
source scripts/sdk-env.sh
target=$(mktemp -d "${TMPDIR:-/tmp}/itops-review.XXXXXXXX")
echo "Review directory: $target"
cp -R src now.config.json package.json package-lock.json "$target/"
ln -s "$PWD/node_modules" "$target/node_modules"
node_modules/.bin/now-sdk transform --directory "$target" --no-format --no-update-check
(cd "$target" && npm run build -- --no-update-check)
git diff --no-index --stat src "$target/src" || test "$?" = 1
