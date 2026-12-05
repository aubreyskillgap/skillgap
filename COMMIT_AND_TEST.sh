#!/bin/bash

# Quick Commit and Deploy Script

echo "📦 Committing changes..."

cd updated-repo

git add apps/api/src/modules/payments/payments.service.ts
git add apps/api/src/modules/payments/payments.controller.ts
git add apps/api/src/modules/payments/gateways/bachs.gateway.ts
git add apps/mobile/app/(tabs)/components/wallet/withdraw.tsx
git add apps/mobile/services/transaction.ts

git commit -m "fix: add comprehensive withdrawal fixes

Backend changes:
- Implement proper Bachs account resolution via direct API call
- Handle unsupported resolution gracefully (404 responses)
- Add fallback for empty account names (BankName + AccountNumber)
- Add 13+ debug checkpoints throughout withdrawal flow
- Fix TypeScript build error (paymentGateway field)

Mobile changes:
- Handle unsupported account resolution gracefully
- Add account name input field for manual entry
- Remove blocking on empty account names (backend handles)
- Add debug logging for withdrawal requests

Temporary fix:
- Backend creates placeholder names when resolution unsupported
- Allows testing with old mobile app v1.1.0
- Bachs will validate if placeholder names are acceptable
- Full debug logging to track all steps

If Bachs accepts placeholders: Withdrawals work immediately
If Bachs rejects: Need to build new mobile app v1.2.0

Per: https://docs.bachs.io/api-reference/misc/resolve-a-bank-account
Fixes: Persistent withdrawal silent error"

echo "✅ Changes committed!"
echo ""
echo "🚀 Pushing to GitHub..."

git push origin main

if [ $? -eq 0 ]; then
  echo "✅ Pushed successfully!"
  echo ""
  echo "⏳ Wait 5-10 minutes for GitHub Actions to build Docker image"
  echo ""
  echo "Then on production server run:"
  echo "  cd /var/www/skillgap/prod"
  echo "  docker-compose pull api"
  echo "  docker-compose up -d api"
  echo "  docker logs -f skillgap-api --tail 100"
  echo ""
  echo "Then test withdrawal and share logs!"
else
  echo "❌ Push failed! Check git status and try again."
  exit 1
fi
