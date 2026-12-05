#!/bin/bash

# Production API Restart Script
# Run this on your production server after pushing code changes

echo "🔍 Finding running containers..."
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}"

echo ""
echo "📋 Looking for API container..."

# Try common container names
API_CONTAINER=$(docker ps --format "{{.Names}}" | grep -i "api" | head -n 1)

if [ -z "$API_CONTAINER" ]; then
  echo "❌ No API container found!"
  echo ""
  echo "Available containers:"
  docker ps --format "{{.Names}}"
  echo ""
  echo "To restart manually:"
  echo "  docker restart <container-name>"
  exit 1
fi

echo "✅ Found API container: $API_CONTAINER"
echo ""
echo "🔄 Restarting container..."
docker restart "$API_CONTAINER"

if [ $? -eq 0 ]; then
  echo "✅ Container restarted successfully!"
  echo ""
  echo "📊 Watching logs (press Ctrl+C to stop)..."
  sleep 2
  docker logs -f "$API_CONTAINER" --tail 50
else
  echo "❌ Failed to restart container!"
  exit 1
fi
