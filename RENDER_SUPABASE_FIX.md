# Fix Render ↔ Supabase IPv6 Connection Issue

## Problem
Render is resolving Supabase hostname to IPv6 address but doesn't have IPv6 connectivity, causing:
```
connect ENETUNREACH 2406:da18:167b:f902:1a0e:574d:7095:4ebe:5432
```

## Solution: Use Supabase Connection Pooler

Supabase provides a **connection pooler** (PgBouncer) on port **6543** that often works better with cloud platforms.

### Steps to Fix:

1. **Get your Connection Pooler URL from Supabase:**
   - Go to https://supabase.com/dashboard
   - Select your project
   - Go to **Settings** → **Database**
   - Scroll to **Connection string** section
   - Find **Connection pooling** tab/section
   - Copy the **Connection pooling** string (uses port 6543)

2. **Update DATABASE_URL on Render:**
   
   **OLD (Direct Connection - Port 5432):**
   ```
   postgresql://postgres:avaahan@2026@db.lvhjgcdhpsdcvdtyrkfj.supabase.co:5432/postgres
   ```
   
   **NEW (Connection Pooler - Port 6543):**
   ```
   postgresql://postgres:avaahan@2026@db.lvhjgcdhpsdcvdtyrkfj.supabase.co:6543/postgres?pgbouncer=true
   ```
   
   **Changes:**
   - Port: `5432` → `6543`
   - Add query param: `?pgbouncer=true`

3. **Update on Render:**
   - Go to your Render dashboard
   - Select your backend service
   - Go to **Environment** tab
   - Find `DATABASE_URL` variable
   - Click **Edit** and update to the pooler URL
   - Click **Save**
   - Service will automatically redeploy

## Alternative: IPv4-Only Hostname (If Available)

Some Supabase projects have IPv4-only hostnames. Check your Supabase dashboard for alternative connection strings.

## Verify the Fix:

After updating, check your backend health endpoint:
```bash
curl https://avaahan-26-desi-maximalism.onrender.com/api/health
```

Should return:
```json
{
  "status": "healthy",
  "database": "connected",
  "timestamp": "..."
}
```

## Test Registration:

1. Go to https://avaahan-26-ideathon.vercel.app/
2. Fill in a test registration
3. Submit
4. Check if it appears in Supabase database

---

**Note:** The connection pooler is recommended for production deployments as it handles connection pooling efficiently and works better with serverless/cloud platforms.
