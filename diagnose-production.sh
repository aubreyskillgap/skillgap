#!/bin/bash
# Production Server Diagnostic Script
# Run this on the production server (root@68.183.17.223)

echo "=================================================="
echo "🔍 SkillGap Production Diagnostics"
echo "=================================================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 1. Check Docker Containers Status
echo -e "${YELLOW}1. Checking Docker Containers...${NC}"
docker ps --filter name=skillgap --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" || {
    echo -e "${RED}❌ Failed to list containers${NC}"
}
echo ""

# 2. Check Categories Count
echo -e "${YELLOW}2. Checking Categories Count in Database...${NC}"
CATEGORY_COUNT=$(docker exec skillgap-db psql -U skillgap -d skillgap -t -c "SELECT COUNT(*) FROM \"Category\";" 2>&1)
if [ $? -eq 0 ]; then
    CATEGORY_COUNT=$(echo $CATEGORY_COUNT | tr -d ' ')
    echo -e "Category count: ${GREEN}$CATEGORY_COUNT${NC}"
    
    if [ "$CATEGORY_COUNT" -eq "0" ]; then
        echo -e "${RED}❌ Categories table is EMPTY - this is the problem!${NC}"
    elif [ "$CATEGORY_COUNT" -lt "30" ]; then
        echo -e "${YELLOW}⚠️  Only $CATEGORY_COUNT categories (expected 30+)${NC}"
    else
        echo -e "${GREEN}✅ Categories properly seeded${NC}"
    fi
else
    echo -e "${RED}❌ Failed to query database: $CATEGORY_COUNT${NC}"
fi
echo ""

# 3. Check if Category table exists
echo -e "${YELLOW}3. Checking if Category table exists...${NC}"
TABLE_EXISTS=$(docker exec skillgap-db psql -U skillgap -d skillgap -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'Category');" 2>&1)
if [ $? -eq 0 ]; then
    echo -e "Table exists: ${GREEN}$TABLE_EXISTS${NC}"
else
    echo -e "${RED}❌ Failed to check table existence: $TABLE_EXISTS${NC}"
fi
echo ""

# 4. View Sample Categories (if any)
echo -e "${YELLOW}4. Sample Categories:${NC}"
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT id, name, \"parentId\" FROM \"Category\" LIMIT 10;" 2>&1 || {
    echo -e "${RED}❌ Failed to fetch categories${NC}"
}
echo ""

# 5. Check API Container Logs (last 50 lines)
echo -e "${YELLOW}5. API Container Logs (last 50 lines):${NC}"
docker logs skillgap-api --tail 50 2>&1 || {
    echo -e "${RED}❌ Failed to fetch API logs${NC}"
}
echo ""

# 6. Check for Errors in API Logs
echo -e "${YELLOW}6. Recent Errors in API Logs:${NC}"
docker logs skillgap-api --tail 500 2>&1 | grep -i "error\|exception\|failed" | tail -20 || {
    echo -e "${GREEN}✅ No recent errors found${NC}"
}
echo ""

# 7. Check if Seed Script Evidence in Logs
echo -e "${YELLOW}7. Checking if Seed Script Ran:${NC}"
SEED_LOGS=$(docker logs skillgap-api 2>&1 | grep -i "seed" | tail -10)
if [ -z "$SEED_LOGS" ]; then
    echo -e "${RED}❌ No seed script logs found${NC}"
else
    echo -e "${GREEN}Seed logs found:${NC}"
    echo "$SEED_LOGS"
fi
echo ""

# 8. Test Categories API Endpoint
echo -e "${YELLOW}8. Testing Categories API Endpoint:${NC}"
API_RESPONSE=$(curl -s -w "\nHTTP_CODE:%{http_code}" https://api.skillgap.co/api/v1/categories/subcategories 2>&1)
HTTP_CODE=$(echo "$API_RESPONSE" | grep "HTTP_CODE:" | cut -d':' -f2)

if [ "$HTTP_CODE" = "200" ]; then
    echo -e "${GREEN}✅ API returned 200 OK${NC}"
    echo "Response preview:"
    echo "$API_RESPONSE" | grep -v "HTTP_CODE:" | head -c 500
elif [ "$HTTP_CODE" = "500" ]; then
    echo -e "${RED}❌ API returned 500 Internal Server Error${NC}"
    echo "This confirms categories are not properly seeded"
else
    echo -e "${YELLOW}⚠️  API returned HTTP $HTTP_CODE${NC}"
fi
echo ""

# 9. Check Database Connection
echo -e "${YELLOW}9. Testing Database Connection:${NC}"
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT version();" 2>&1 | head -5 || {
    echo -e "${RED}❌ Database connection failed${NC}"
}
echo ""

# 10. Summary and Recommendations
echo "=================================================="
echo -e "${YELLOW}📋 SUMMARY${NC}"
echo "=================================================="

if [ "$CATEGORY_COUNT" = "0" ] || [ -z "$CATEGORY_COUNT" ]; then
    echo -e "${RED}🔴 ISSUE CONFIRMED: Categories table is empty${NC}"
    echo ""
    echo "RECOMMENDED FIX:"
    echo "Run the seed script to populate categories:"
    echo ""
    echo -e "${GREEN}docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts${NC}"
    echo ""
elif [ "$CATEGORY_COUNT" -lt "30" ]; then
    echo -e "${YELLOW}⚠️  Categories table has fewer than expected entries${NC}"
    echo "Consider re-running the seed script"
else
    echo -e "${GREEN}✅ Categories are properly seeded${NC}"
    
    if [ "$HTTP_CODE" = "500" ]; then
        echo -e "${RED}❌ But API is still returning 500 error${NC}"
        echo "Check API logs above for the actual error"
    fi
fi

echo ""
echo "=================================================="
echo "Diagnostic Complete"
echo "=================================================="
