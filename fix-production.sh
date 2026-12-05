#!/bin/bash
# Production Fix Script
# Run this in Git Bash

SERVER="root@76.13.252.153"
PASSWORD="Vw)v5rW4y)QRtIlp"

echo "=================================================="
echo "🔧 SkillGap Production Fix Script"
echo "=================================================="
echo ""
echo "Server: $SERVER"
echo ""

# Function to run SSH commands
run_ssh() {
    sshpass -p "$PASSWORD" ssh -o StrictHostKeyChecking=no "$SERVER" "$1"
}

# 1. Check current category count
echo "1. Checking current category count..."
CATEGORY_COUNT=$(run_ssh "docker exec skillgap-db psql -U skillgap -d skillgap -t -c 'SELECT COUNT(*) FROM \"Category\";'" | tr -d ' \r\n')
echo "   Current categories: $CATEGORY_COUNT"
echo ""

if [ "$CATEGORY_COUNT" = "0" ] || [ -z "$CATEGORY_COUNT" ]; then
    echo "❌ Categories table is EMPTY!"
    echo ""
    
    # 2. Run seed script
    echo "2. Running seed script to populate categories..."
    run_ssh "docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts"
    echo ""
    
    # 3. Verify seeding worked
    echo "3. Verifying categories were seeded..."
    NEW_COUNT=$(run_ssh "docker exec skillgap-db psql -U skillgap -d skillgap -t -c 'SELECT COUNT(*) FROM \"Category\";'" | tr -d ' \r\n')
    echo "   New category count: $NEW_COUNT"
    echo ""
    
    if [ "$NEW_COUNT" -gt "30" ]; then
        echo "✅ SUCCESS! Categories seeded successfully!"
    else
        echo "⚠️  Warning: Expected 30+ categories, got $NEW_COUNT"
    fi
else
    echo "✅ Categories already exist ($CATEGORY_COUNT categories)"
fi

# 4. Show sample categories
echo ""
echo "4. Sample categories:"
run_ssh "docker exec skillgap-db psql -U skillgap -d skillgap -c 'SELECT name FROM \"Category\" WHERE \"parentId\" IS NOT NULL LIMIT 10;'"
echo ""

# 5. Check API logs for errors
echo "5. Checking for recent API errors..."
run_ssh "docker logs skillgap-api --tail 50 2>&1 | grep -i error | tail -5"
echo ""

# 6. Test API endpoint
echo "6. Testing API endpoint..."
curl -s -w "\nHTTP Status: %{http_code}\n" https://api.skillgap.co/api/v1/categories/subcategories | head -c 300
echo ""
echo ""

echo "=================================================="
echo "✅ Fix Complete!"
echo "=================================================="
echo ""
echo "Next steps:"
echo "- Test registration in mobile app"
echo "- Verify 'Preferred Games' page shows categories"
echo ""
