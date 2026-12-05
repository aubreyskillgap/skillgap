# How to Access Production Server from Windows

## Server Details
- **IP:** 68.183.17.223
- **User:** root
- **API URL:** https://api.skillgap.co

---

## Option 1: Install OpenSSH Client (Recommended)

### Windows 10/11:
1. Open **Settings**
2. Go to **Apps** > **Optional Features**
3. Click **Add a feature**
4. Search for **"OpenSSH Client"**
5. Install it
6. Open **Command Prompt** or **PowerShell**
7. Run: `ssh root@68.183.17.223`

---

## Option 2: Use PuTTY

### Download and Install:
1. Download PuTTY from: https://www.putty.org/
2. Install PuTTY
3. Open PuTTY
4. Enter Host Name: `68.183.17.223`
5. Port: `22`
6. Connection type: `SSH`
7. Click **Open**
8. Login as: `root`
9. Enter password when prompted

---

## Option 3: Use Git Bash

If you have Git for Windows installed:

1. Open **Git Bash** (search in Start menu)
2. Run: `ssh root@68.183.17.223`
3. Enter password when prompted

---

## Option 4: Use WSL (Windows Subsystem for Linux)

### If WSL is installed:
1. Open **Command Prompt** or **PowerShell**
2. Run: `wsl`
3. Run: `ssh root@68.183.17.223`

### If WSL is not installed:
1. Open **PowerShell as Administrator**
2. Run: `wsl --install`
3. Restart computer
4. Open WSL and run: `ssh root@68.183.17.223`

---

## Commands to Run Once Connected

### Quick Diagnostic:
```bash
# Run the diagnostic script
bash /var/www/skillgap/prod/diagnose-production.sh
```

### Manual Check:

```bash
# 1. Check categories count
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"

# 2. If count is 0, run seed script
docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts

# 3. Verify seeding worked
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"

# 4. View sample categories
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT name FROM \"Category\" LIMIT 10;"

# 5. Check API logs
docker logs skillgap-api --tail 50

# 6. Check for errors
docker logs skillgap-api --tail 200 | grep -i error
```

---

## From Windows (Without SSH)

### Test API Endpoint:

**PowerShell:**
```powershell
# Test categories endpoint
Invoke-WebRequest -Uri "https://api.skillgap.co/api/v1/categories/subcategories" -Method GET

# Or run the diagnostic script
.\diagnose-production.ps1
```

**Browser:**
1. Open browser
2. Navigate to: https://api.skillgap.co/api/v1/categories/subcategories
3. Check the response

---

## Run Diagnostics Scripts

### Bash Script (on server):
```bash
# Upload script to server (from local machine with SSH)
scp diagnose-production.sh root@68.183.17.223:/root/

# SSH into server
ssh root@68.183.17.223

# Run script
bash /root/diagnose-production.sh
```

### PowerShell Script (on Windows):
```powershell
# Navigate to repo directory
cd "d:\Work\work files\Clients\skillgap\skillgapMobile-main\skillgapMobile-main\updated-repo"

# Run diagnostic script
.\diagnose-production.ps1
```

---

## Expected Outputs

### If Categories ARE Seeded (Good):
```
Category count: 36
✅ Categories properly seeded
API Status: 200
```

### If Categories NOT Seeded (Problem):
```
Category count: 0
❌ Categories table is EMPTY!
API Status: 500
```

---

## Fix Command (If Categories Empty)

### Single Command Fix:
```bash
ssh root@68.183.17.223 "docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts && docker exec skillgap-db psql -U skillgap -d skillgap -c 'SELECT COUNT(*) FROM \"Category\";'"
```

This will:
1. Run the seed script
2. Show the new category count

---

## Troubleshooting

### SSH Connection Refused:
- Check if SSH service is running on server
- Verify firewall allows port 22
- Check if server IP is correct

### Authentication Failed:
- Verify you have the correct password/key
- Check if SSH key is configured in ~/.ssh/

### Docker Commands Fail:
- Check if Docker is running: `systemctl status docker`
- Restart Docker: `systemctl restart docker`

### Database Connection Error:
- Check if Postgres container is running: `docker ps | grep skillgap-db`
- Check database logs: `docker logs skillgap-db --tail 50`

---

## Quick Reference

| Task | Command |
|------|---------|
| Connect to server | `ssh root@68.183.17.223` |
| Check categories | `docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"` |
| Run seed script | `docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts` |
| View API logs | `docker logs skillgap-api --tail 100` |
| Test API | `curl https://api.skillgap.co/api/v1/categories/subcategories` |
| Restart API | `docker restart skillgap-api` |
| Check containers | `docker ps` |

---

## Security Notes

- Keep SSH credentials secure
- Use SSH keys instead of passwords when possible
- Don't share server access publicly
- Rotate credentials periodically
