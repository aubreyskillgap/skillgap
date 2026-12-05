#!/bin/bash
# EAS Build pre-install hook for pnpm monorepo
# This script runs on EAS cloud builders before dependency installation.
# It ensures pnpm is available and workspace dependencies resolve correctly.

set -euo pipefail

echo ">>> EAS pre-install: setting up pnpm for monorepo build..."

# Install pnpm globally if not present
if ! command -v pnpm &> /dev/null; then
  echo ">>> Installing pnpm..."
  npm install -g pnpm
fi

# Navigate to workspace root (two levels up from apps/mobile)
WORKSPACE_ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
echo ">>> Workspace root: $WORKSPACE_ROOT"

# Install all workspace dependencies from the root
cd "$WORKSPACE_ROOT"
echo ">>> Running pnpm install from workspace root..."
pnpm install --frozen-lockfile || pnpm install

echo ">>> EAS pre-install complete."

