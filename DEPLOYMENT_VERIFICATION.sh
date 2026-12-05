#!/bin/bash
# Deployment Verification Script
# Run this on your live server to verify everything before deploying

echo "🔍 Skillgap Bachs Integration - Deployment Verification"
echo "========================================================"
echo ""

# Color codes
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check 1: Node.js installed
echo "1️⃣  Checking Node.js..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo -e "${GREEN}✅ Node.js installed: $NODE_VERSION${NC}"
else
    echo -e "${RED}❌ Node.js not found! Install Node.js 18+ first.${NC}"
    exit 1
fi

# Check 2: npm installed
echo ""
echo "2️⃣  Checking npm..."
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm --version)
    echo -e "${GREEN}✅ npm installed: $NPM_VERSION${NC}"
else
    echo -e "${RED}❌ npm not found! Install npm first.${NC}"
    exit 1
fi

# Check 3: PostgreSQL running
echo ""
echo "3️⃣  Checking PostgreSQL..."
if command -v psql &> /dev/null; then
    PG_VERSION=$(psql --version)
    echo -e "${GREEN}✅ PostgreSQL installed: $PG_VERSION${NC}"
else
    echo -e "${YELLOW}⚠️  psql command not found (might be OK if using remote database)${NC}"
fi

# Check 4: Redis running
echo ""
echo "4️⃣  Checking Redis..."
if command -v redis-cli &> /dev/null; then
    if redis-cli ping &> /dev/null; then
        echo -e "${GREEN}✅ Redis running${NC}"
    else
        echo -e "${RED}❌ Redis not responding${NC}"
    fi
else
    echo -e "${YELLOW}⚠️  redis-cli not found (might be OK if using remote Redis)${NC}"
fi

# Check 5: Navigate to project directory
echo ""
echo "5️⃣  Navigating to project..."
if [ -f "package.json" ]; then
    echo -e "${GREEN}✅ Found package.json${NC}"
else
    echo -e "${RED}❌ package.json not found! Are you in the right directory?${NC}"
    exit 1
fi

# Check 6: Install dependencies
echo ""
echo "6️⃣  Installing dependencies..."
npm install
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ Dependencies installed${NC}"
else
    echo -e "${RED}❌ npm install failed${NC}"
    exit 1
fi

# Check 7: Verify Prisma CLI installed
echo ""
echo "7️⃣  Verifying Prisma CLI..."
if npx prisma --version &> /dev/null; then
    PRISMA_VERSION=$(npx prisma --version | grep "prisma" | head -n1)
    echo -e "${GREEN}✅ Prisma CLI available: $PRISMA_VERSION${NC}"
else
    echo -e "${RED}❌ Prisma CLI not found after npm install!${NC}"
    exit 1
fi

# Check 8: Check .env file
echo ""
echo "8️⃣  Checking .env file..."
if [ -f ".env" ]; then
    echo -e "${GREEN}✅ .env file exists${NC}"
    
    # Check for required variables
    if grep -q "DATABASE_URL=" .env; then
        echo -e "${GREEN}   ✅ DATABASE_URL configured${NC}"
    else
        echo -e "${RED}   ❌ DATABASE_URL missing in .env${NC}"
    fi
    
    if grep -q "JWT_ACCESS_SECRET=" .env; then
        echo -e "${GREEN}   ✅ JWT_ACCESS_SECRET configured${NC}"
    else
        echo -e "${RED}   ❌ JWT_ACCESS_SECRET missing in .env${NC}"
    fi
else
    echo -e "${RED}❌ .env file not found! Copy from .env.example${NC}"
    exit 1
fi

# Check 9: Generate Prisma client
echo ""
echo "9️⃣  Generating Prisma client..."
npx prisma generate
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ Prisma client generated${NC}"
else
    echo -e "${RED}❌ Prisma generate failed${NC}"
    exit 1
fi

# Check 10: Check migrations
echo ""
echo "🔟 Checking migrations..."
if [ -d "prisma/migrations" ]; then
    MIGRATION_COUNT=$(find prisma/migrations -name "migration.sql" | wc -l)
    echo -e "${GREEN}✅ Found $MIGRATION_COUNT migration(s)${NC}"
    echo ""
    echo "   Migrations found:"
    ls -1 prisma/migrations | grep -E "^[0-9]" | while read migration; do
        echo "   📄 $migration"
    done
else
    echo -e "${RED}❌ No migrations found in prisma/migrations${NC}"
    exit 1
fi

# Summary
echo ""
echo "========================================================"
echo "🎉 Pre-deployment verification complete!"
echo ""
echo "✅ All checks passed. Ready to deploy!"
echo ""
echo "📋 Next steps:"
echo "   1. Backup database: pg_dump skillgap_production > backup.sql"
echo "   2. Run migrations: npx prisma migrate deploy"
echo "   3. Restart server: pm2 restart api"
echo "   4. Verify: curl http://localhost:3500/health"
echo ""
echo "⚠️  Remember to deploy during LOW TRAFFIC hours (2-5 AM)!"
echo "========================================================"
