# Manual Fix Steps - Run in Git Bash

## Server Credentials
- **Server:** `root@76.13.252.153`
- **Password:** `Vw)v5rW4y)QRtIlp`

---

## Step-by-Step Instructions

### 1. Open Git Bash
- Press **Windows Key**
- Type **"Git Bash"**
- Press **Enter**

### 2. Connect to Server
Copy and paste this command:

```bash
ssh root@76.13.252.153
```

When prompted for password, paste: `Vw)v5rW4y)QRtIlp`

**Note:** The password won't show while typing - this is normal!

---

### 3. Once Connected, Run These Commands

#### Check Categories Count:
```bash
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"
```

**Expected output if problem exists:**
```
 count 
-------
     0
(1 row)
```

---

#### If Count is 0, Run Seed Script:
```bash
docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts
```

**This will:**
- Create 6 parent categories (Football, Basketball, Video Games, etc.)
- Create 30+ subcategories (FIFA, PES, NBA 2K, COD, etc.)
- Takes about 10-15 seconds

**Expected output:**
```
Database seeding started...
Seeding roles and permissions...
Seeding categories...
✅ Seeded 6 parent categories
✅ Seeded 30+ subcategories
Database seeding completed successfully!
```

---

#### Verify Seeding Worked:
```bash
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"
```

**Expected output:**
```
 count 
-------
    36
(1 row)
```

---

#### View Sample Categories:
```bash
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT name FROM \"Category\" LIMIT 10;"
```

**Expected output:**
```
    name    
-----------
 Football
 Basketball
 Video Games
 FIFA
 PES
 NBA 2K
 Call of Duty
 Fortnite
 Chess
 Checkers
(10 rows)
```

---

#### Check API Logs (Optional):
```bash
docker logs skillgap-api --tail 50
```

Look for any errors. If seed ran successfully, you shouldn't see errors.

---

#### Test API Endpoint:
```bash
curl https://api.skillgap.co/api/v1/categories/subcategories
```

**Expected output:**
```json
{
  "success": true,
  "data": [
    {
      "id": "...",
      "name": "FIFA",
      "parentId": "...",
      "parent": {
        "id": "...",
        "name": "Football"
      }
    },
    // ... more categories
  ]
}
```

---

### 4. Exit Server
```bash
exit
```

---

## Quick Copy-Paste Commands

For speed, copy this entire block and paste into Git Bash after connecting:

```bash
# Check categories
echo "Checking categories..."
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"

# Run seed script
echo "Running seed script..."
docker exec skillgap-api npx tsx /app/apps/api/prisma/seed.ts

# Verify
echo "Verifying..."
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT COUNT(*) FROM \"Category\";"

# Show samples
echo "Sample categories:"
docker exec skillgap-db psql -U skillgap -d skillgap -c "SELECT name FROM \"Category\" LIMIT 10;"

# Test API
echo "Testing API..."
curl -s https://api.skillgap.co/api/v1/categories/subcategories | head -c 500

echo "Done!"
```

---

## Troubleshooting

### "Permission denied" Error:
- Double-check password: `Vw)v5rW4y)QRtIlp`
- Try again, password doesn't show when typing

### "Connection refused":
- Check server IP: `76.13.252.153`
- Verify server is running

### "docker: command not found":
- You might not be connected to the server
- Run `ssh root@76.13.252.153` first

### Seed script fails:
- Check API logs: `docker logs skillgap-api --tail 100`
- Verify database is running: `docker ps | grep skillgap-db`

---

## Success Indicators

✅ Category count is 36  
✅ Sample categories show FIFA, PES, NBA 2K, etc.  
✅ API endpoint returns 200 status  
✅ API response contains array of categories  
✅ No errors in API logs  

---

## After Fix Complete

1. **Test mobile app** - "Preferred Games" page should show categories
2. **Test registration** - Full flow should work
3. **Monitor** - Check API logs: `docker logs skillgap-api -f`

---

## Time Estimate
- Connect to server: 1 min
- Run diagnostics: 1 min
- Execute seed script: 1 min
- Verify & test: 2 min
- **Total: ~5 minutes**

---

## Need Help?

If you encounter any issues:
1. Take a screenshot of the error
2. Copy the full error message
3. Share the output of: `docker logs skillgap-api --tail 100`
