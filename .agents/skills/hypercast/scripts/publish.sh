#!/usr/bin/env bash
# hypercast publish — convert and publish a blog post to dev.to as a draft
# Usage: bash publish.sh <slug> [--dry-run]
# Env:   DEVTO_API_KEY must be set (unless --dry-run)
# Both skill copies run one converter, kept in .claude/skills/hypercast.
set -euo pipefail

exec node "$(dirname "$0")/../../../../.claude/skills/hypercast/scripts/convert.js" "$@"
