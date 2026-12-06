#!/bin/bash

# CI/CD Changes Validation Script
# Validates that all Docker Hub CI/CD changes were applied correctly

set -e

GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m'

echo -e "${YELLOW}🔍 Validating CI/CD Changes...${NC}\n"

ERRORS=0

# 1. Check CI workflow has docker jobs
echo -n "✓ Checking CI workflow docker jobs... "
if grep -q "docker-api:" .github/workflows/ci.yml && grep -q "docker-web:" .github/workflows/ci.yml; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: docker-api or docker-web jobs not found in ci.yml"
    ERRORS=$((ERRORS+1))
fi

# 2. Check CI uses Docker Hub login
echo -n "✓ Checking CI Docker Hub authentication... "
if grep -q "docker/login-action@v3" .github/workflows/ci.yml && grep -q "secrets.DOCKER_USERNAME" .github/workflows/ci.yml; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: Docker Hub login not configured in ci.yml"
    ERRORS=$((ERRORS+1))
fi

# 3. Check CD workflow enables Docker login
echo -n "✓ Checking CD workflow Docker login... "
if grep -q "echo \$DOCKER_PASSWORD | docker login" .github/workflows/cd.yml && ! grep -q "# echo \$DOCKER_PASSWORD" .github/workflows/cd.yml; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: Docker login still commented out in cd.yml"
    ERRORS=$((ERRORS+1))
fi

# 4. Check CD passes environment variables
echo -n "✓ Checking CD environment variables... "
if grep -q "envs: DOCKER_USERNAME,DOCKER_PASSWORD" .github/workflows/cd.yml; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: envs: DOCKER_USERNAME,DOCKER_PASSWORD not found in cd.yml"
    ERRORS=$((ERRORS+1))
fi

# 5. Check deploy script uses image pull
echo -n "✓ Checking deploy script uses image pull... "
if grep -q "docker compose.*pull api web" scripts/deploy.sh && ! grep -q "docker cp apps/api/src" scripts/deploy.sh; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: deploy.sh still using hot-reload or not pulling images"
    ERRORS=$((ERRORS+1))
fi

# 6. Check deploy script has authentication check
echo -n "✓ Checking deploy script authentication... "
if grep -q "docker info.*grep.*Username" scripts/deploy.sh; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: Authentication check missing in deploy.sh"
    ERRORS=$((ERRORS+1))
fi

# 7. Check prod docker-compose has correct image format
echo -n "✓ Checking production docker-compose... "
if grep -q "image:.*skillgap-api:latest" docker-compose.prod.yml && grep -q "image:.*skillgap-web:latest" docker-compose.prod.yml; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: Image format incorrect in docker-compose.prod.yml"
    ERRORS=$((ERRORS+1))
fi

# 8. Check staging docker-compose has correct image format
echo -n "✓ Checking staging docker-compose... "
if grep -q "image:.*skillgap-api:staging" docker-compose.staging.yml && grep -q "image:.*skillgap-web:staging" docker-compose.staging.yml; then
    echo -e "${GREEN}PASS${NC}"
else
    echo -e "${RED}FAIL${NC}"
    echo "  Error: Image format incorrect in docker-compose.staging.yml"
    ERRORS=$((ERRORS+1))
fi

# 9. Check YAML syntax in workflows
echo -n "✓ Checking YAML syntax... "
if command -v yamllint &> /dev/null; then
    if yamllint -d relaxed .github/workflows/*.yml 2>&1 | grep -q "error"; then
        echo -e "${RED}FAIL${NC}"
        echo "  Error: YAML syntax errors found"
        ERRORS=$((ERRORS+1))
    else
        echo -e "${GREEN}PASS${NC}"
    fi
else
    echo -e "${YELLOW}SKIP (yamllint not installed)${NC}"
fi

# 10. Check bash syntax in deploy script
echo -n "✓ Checking bash syntax... "
if bash -n scripts/deploy.sh 2>&1 | grep -q "error"; then
    echo -e "${RED}FAIL${NC}"
    echo "  Error: Bash syntax errors in deploy.sh"
    ERRORS=$((ERRORS+1))
else
    echo -e "${GREEN}PASS${NC}"
fi

echo ""

if [ $ERRORS -eq 0 ]; then
    echo -e "${GREEN}✅ All validations passed!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Create Docker Hub account"
    echo "2. Add GitHub Secrets (DOCKER_USERNAME, DOCKER_PASSWORD)"
    echo "3. Push to test branch to verify CI builds"
    echo "4. Merge to main to deploy"
    exit 0
else
    echo -e "${RED}❌ $ERRORS validation(s) failed!${NC}"
    echo ""
    echo "Please review the errors above and fix the issues."
    echo "See CICD_CHANGES_APPLIED.md for expected configuration."
    exit 1
fi
