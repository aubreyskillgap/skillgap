#!/bin/bash

# Script to apply the missing Bachs feature flags migration
# Run this on the production server after SSH'ing in

set -e

echo "🚀 Applying Bachs feature flags migration..."

# Navigate to the app directory (adjust this path to your production setup)
cd /var/www/skillgap/prod

# Pull the latest changes if you haven't already
echo "📥 Pulling latest code..."
git pull origin main

# Run migrations
echo "🔄 Running Prisma migrations..."
docker compose exec api npx prisma migrate deploy

echo "✅ Migration applied successfully!"
