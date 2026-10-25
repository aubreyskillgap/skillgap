#!/bin/bash

set -e # Exit on any error

# --- Configuration ---
ENV=${1:-"prod"}
COMPOSE_FILE="docker-compose.$ENV.yml"

if [ "$ENV" == "prod" ]; then
    APP_NAME="skillgap"
    API_CONTAINER="skillgap-api"
    DB_CONTAINER="skillgap-db"
    WEB_CONTAINER="skillgap-web"
    EXPECTED_API_BASE_URL="https://api.skillgap.co/api/v1"
else
    APP_NAME="skillgap-$ENV"
    API_CONTAINER="skillgap-api-$ENV"
    DB_CONTAINER="skillgap-db-$ENV"
    WEB_CONTAINER="skillgap-web-$ENV"
    EXPECTED_API_BASE_URL="http://76.13.252.153:3501/api/v1"
fi

# Colors for output
GREEN='\033[0-32m'
YELLOW='\033[1-33m'
RED='\033[0-31m'
NC='\033[0m' # No Color

echo -e "${YELLOW}🚀 Starting deployment for $APP_NAME (Environment: $ENV)...${NC}"

# 1. Environment Check
if [ ! -f ".env" ]; then
    echo -e "${RED}❌ Error: .env file not found. Please create it first.${NC}"
    exit 1
fi

# Load environment variables robustly
while IFS= read -r line || [ -n "$line" ]; do
  # Skip comments and empty lines
  [[ "$line" =~ ^#.*$ ]] || [[ -z "$line" ]] && continue
  # Export the variable
  export "$line"
done < .env

# 2. Sync Status
echo -e "${GREEN}✅ Config files synchronized via CD.${NC}"

# 2b. Prepare the pre-deploy backup directory BEFORE Docker starts.
# The db-backup service bind-mounts ./backups/<env>, so Docker would create the
# parent ./backups as root if it did not exist yet. Creating it here as the
# deploy user keeps the pre-deploy dump writable without touching the existing
# backup tree. This only checks access; it never modifies backup data.
if ! mkdir -p backups 2>/dev/null; then
    echo -e "${RED}❌ Error: cannot create $(pwd)/backups. Check permissions on $(pwd).${NC}"
    exit 1
fi
if ! touch backups/.predeploy-write-check 2>/dev/null; then
    echo -e "${RED}❌ Error: $(pwd)/backups is not writable by $(whoami).${NC}"
    echo -e "${YELLOW}  Fix the directory ownership only (do NOT use -R):${NC}"
    echo -e "    sudo chown $(whoami) $(pwd)/backups"
    exit 1
fi
rm -f backups/.predeploy-write-check
echo -e "${GREEN}✅ Pre-deploy backup directory is writable: $(pwd)/backups${NC}"

# 3. Pull and Start Infrastructure (Registry-First)
echo -e "${YELLOW}📥 Pulling latest images from registry...${NC}"
docker compose -p $APP_NAME -f $COMPOSE_FILE pull

echo -e "${YELLOW}🏗️ Starting Docker containers...${NC}"
# For staging, we aggressively remove containers to avoid persistent naming conflicts
if [ "$ENV" == "staging" ]; then
    echo -e "${YELLOW}🧹 Clearing existing staging containers...${NC}"
    docker rm -f skillgap-api-staging skillgap-db-staging skillgap-redis-staging skillgap-web-staging 2>/dev/null || true
fi
docker compose -p $APP_NAME -f $COMPOSE_FILE up -d --remove-orphans

# 4. Wait for DB to be healthy
echo -e "${YELLOW}⏳ Waiting for database to be ready (Container: $DB_CONTAINER)...${NC}"
RETRIES=15
while ! docker exec $DB_CONTAINER pg_isready -U $POSTGRES_USER > /dev/null 2>&1; do
    echo -ne "  Retrying... ($RETRIES left)\r"
    sleep 3
    RETRIES=$((RETRIES-1))
    if [ $RETRIES -le 0 ]; then
        echo -e "${RED}❌ Database service failed to start or connection refused.${NC}"
        docker compose -p $APP_NAME -f $COMPOSE_FILE logs db
        exit 1
    fi
done
echo -e "${GREEN}  DB is ready!${NC}"

# 4b. Verify the web image was built for THIS environment.
# NEXT_PUBLIC_API_BASE_URL is frozen into the image at build time, so a
# wrong-tagged image (e.g. the production build pulled into staging) cannot be
# corrected at runtime. Check the baked bundle before migrating.
if ! docker exec "$WEB_CONTAINER" sh -lc "grep -r -q -F '$EXPECTED_API_BASE_URL' /app/apps/website/.next"; then
    echo -e "${RED}❌ Error: $WEB_CONTAINER does not bake $EXPECTED_API_BASE_URL.${NC}"
    echo -e "${YELLOW}  The pulled image targets a different environment. Check the CI tag/build args.${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Web image targets $EXPECTED_API_BASE_URL${NC}"

# 5. Run Database Migrations
echo -e "${YELLOW}🔄 Backing up the database before migrations...${NC}"
DUMP_FILE="backups/predeploy-$(date +%Y%m%d-%H%M%S).dump"
# `backups/` was created and verified writable in step 2b, before Docker could
# claim it. Abort before migrations if the dump cannot be written.
if ! docker exec $DB_CONTAINER pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc > "$DUMP_FILE"; then
    echo -e "${RED}❌ Pre-deploy backup failed; aborting before migrations.${NC}"
    rm -f "$DUMP_FILE"
    exit 1
fi
echo -e "${GREEN}✅ Backup written to $DUMP_FILE${NC}"

echo -e "${YELLOW}🔄 Running database migrations...${NC}"
# Production runs `migrate deploy` only. Never add `prisma db push` here: it
# bypasses migration history and causes schema drift. See
# docs/prisma-migrations-production.md.
docker exec $API_CONTAINER npx prisma migrate deploy
docker exec $API_CONTAINER npx prisma generate
docker exec $API_CONTAINER npx prisma migrate status

# 6. Seed Database
echo -e "${YELLOW}🔄 Seeding database...${NC}"
docker exec $API_CONTAINER npx tsx prisma/seed.ts

# 7. Verify Deployment
echo -e "${YELLOW}🔍 Running health checks...${NC}"
STATUS=$(docker inspect -f '{{.State.Status}}' $API_CONTAINER)

if [ "$STATUS" == "running" ]; then
    echo -e "${GREEN}✅ Deployment successful! API is $STATUS.${NC}"
else
    echo -e "${RED}❌ Deployment failed. API is $STATUS.${NC}"
    docker compose -p $APP_NAME -f $COMPOSE_FILE logs --tail=20 api
    exit 1
fi

# 8. Cleanup old images and build cache
echo -e "${YELLOW}🧹 Cleaning up old images and build cache...${NC}"
docker image prune -a -f --filter "until=72h"
docker builder prune -a -f

echo -e "${GREEN}🌐 SkillGap is now live.${NC}"
