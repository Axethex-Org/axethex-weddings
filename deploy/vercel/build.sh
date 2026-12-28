#!/bin/bash
# What Vercel runs after installing the Python packages: build the pages, then bring
# the live database up to date. Previews never touch it.
set -euo pipefail
npm ci --ignore-scripts --no-audit --no-fund
npx ng build
if [ "${VERCEL_ENV:-}" = production ]; then
  python -m alembic upgrade head
fi
