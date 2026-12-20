#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
test "$(node -p "Number(process.versions.node.split('.')[0])")" -ge 24 || { echo 'Install Node.js 24 or newer first.'; exit 1; }
read -r -p 'Read up to 10 posts once using X API credits? Type YES to continue: ' answer
[[ "$answer" == YES ]] || exit 0
read -r -s -p 'X app Bearer Token: ' token
printf '\n'
X_BEARER_TOKEN="$token" node x-pilot.mjs probe
