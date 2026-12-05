set shell := ["powershell.exe", "-NoLogo", "-Command"]

api_dir := "apps/api"
mobile_dir := "apps/mobile"
web_dir := "apps/website"

default:
  @just --list

install:
  pnpm install

# ---------------- API ----------------

api-install:
  cd {{api_dir}}; pnpm install

api:
  cd {{api_dir}}; pnpm start:dev

api-build:
  cd {{api_dir}}; pnpm build

db:
  cd {{api_dir}}; pnpm prisma studio

# ---------------- Mobile ----------------

mobile-install:
  cd {{mobile_dir}}; pnpm install

mobile:
  cd {{mobile_dir}}; npx cross-env EXPO_NO_DOCTOR=1 EXPO_NO_DEPENDENCY_VALIDATION=1 pnpm expo start

mobile-offline:
  cd {{mobile_dir}}; pnpm expo start --offline

mobile-clear:
  cd {{mobile_dir}}; npx cross-env EXPO_NO_DOCTOR=1 EXPO_NO_DEPENDENCY_VALIDATION=1 pnpm expo start -c

# ---------------- Web ----------------

web-install:
  cd {{web_dir}}; pnpm install

web:
  cd {{web_dir}}; pnpm dev

# ---------------- Cleanup ----------------

clean:
    #!powershell
    $paths = @('node_modules', 'pnpm-lock.yaml', 'apps/*/.expo', 'apps/*/node_modules', 'packages/*/node_modules')
    Get-Item $paths -ErrorAction SilentlyContinue | ForEach-Object {
        Write-Host "Cleaning $($_.FullName)"
        if ($_.PSIsContainer) {
            cmd /c "rd /s /q `"$($_.FullName)`""
        } else {
            Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue
        }
    }

# ---------------- Docker ----------------

up:
  docker compose up

up-build:
  docker compose up --build

down:
  docker compose down

# Removes containers AND volumes (clears your node_modules cache)
docker-clean:
  docker compose down -v

# Deep clean: removes all unused Docker data, images, and volumes
docker-prune:
  docker system prune -a --volumes -f

restart:
  docker compose restart

logs *args:
  docker compose logs {{args}}

