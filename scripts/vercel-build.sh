#!/bin/sh
# Vercel build: migrate the live database only for Production deployments, so PR preview
# builds never touch it (cicd-pipeline.md). Migrations use DIRECT_URL (Neon direct, not pooled).
set -eu

if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "VERCEL_ENV=production: applying migrations"
  npx prisma migrate deploy
else
  echo "VERCEL_ENV=${VERCEL_ENV:-unset}: skipping migrations"
fi

npx prisma generate
npx next build
