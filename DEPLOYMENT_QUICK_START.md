# 🚀 Deployment Quick Start - Backend + Database

**Goal:** Deploy backend + database to cloud, connect frontend (already on Vercel)

**Time Required:** 20 minutes  
**Difficulty:** Easy  
**Cost:** ~$5/month

---

## ⚡ TLDR (Do This Now)

1. **Create Supabase** (5 min)
   - Go: https://supabase.com
   - Sign up with GitHub
   - Create project: ideathon-prod
   - Copy connection string

2. **Run Migrations** (2 min)
   ```powershell
   $env:DATABASE_URL="[COPY SUPABASE URL HERE]"
   cd backend
   npm run migrate
   ```

3. **Deploy to Railway** (3 min)
   - Go: https://railway.app
   - Deploy from GitHub
   - Select: avaahan-26-desi-maximalism
   - Copy backend URL

4. **Set Env Variables in Railway** (2 min)
   - Add: DATABASE_URL=[Supabase URL]
   - Add: FRONTEND_URL=[Your Vercel domain]
   - Wait for redeploy

5. **Update Vercel** (5 min)
   - Go: https://vercel.com
   - Add env var: VITE_API_URL=[Railway URL]
   - Redeploy frontend

6. **Test** (3 min)
   - Load frontend
   - Register team
   - Check if data appears

---

## 📋 Full Step-by-Step

### Step 1: Create Supabase Database

**Visit:** https://supabase.com

```
1. Click "Start your project"
2. Sign up with GitHub (fastest)
3. Authorize Supabase
4. Click "Create organization" (or skip)
5. Create new project:
   - Name: ideathon-prod
   - Password: [Strong password!]
   - Region: [Closest to you]
6. Wait 1-2 minutes for creation
```

**Get Connection String:**
```
1. Settings (left sidebar) → Database
2. Find "Connection string"
3. Copy the PostgreSQL URL
   Example: postgresql://postgres:password123@db.supabase.co:5432/postgres
4. SAVE THIS - you'll need it next
```

---

### Step 2: Run Database Migrations

**On Your Laptop:**

```powershell
# Add this to your terminal (replace with Supabase URL)
$env:DATABASE_URL="postgresql://postgres:PASSWORD@db.supabase.co:5432/postgres"

# Go to backend
cd "c:\Users\Maniratna Roy\Documents\IDEATHON 2026\avaahan-26-desi-maximalism\backend"

# Run migrations
npm run migrate

# Should see: ✅ Database migration successful
```

**What this does:**
- Creates all tables in Supabase
- Sets up schemas
- Seeds 10 domains
- Database is now ready!

---

### Step 3: Deploy Backend to Railway

**Visit:** https://railway.app

```
1. Click "Create account"
2. Sign up with GitHub
3. Authorize Railway
4. Click "Create new project"
5. Click "Deploy from GitHub repo"
6. Select repo: avaahan-26-desi-maximalism
7. Select directory: backend (select it)
8. Click "Deploy"
9. Wait for deployment (watch the logs)
10. When done: "✅ Deployment successful"
```

**Get Your Backend URL:**
```
1. Click "Deployments" tab
2. Click your deployment
3. At the top, see the URL
   Example: https://avaahan-ideathon.up.railway.app
4. COPY THIS - you need it for frontend
```

---

### Step 4: Configure Backend Environment Variables

**In Railway Dashboard:**

```
1. Go to Variables tab
2. Add each variable:

   DATABASE_URL
   postgresql://postgres:PASSWORD@db.supabase.co:5432/postgres

   PORT
   3000

   NODE_ENV
   production

   ADMIN_PASSWORD
   comeletsrise

   JWT_SECRET
   [Generate: openssl rand -base64 32 on your PC]

   FRONTEND_URL
   https://your-vercel-domain.vercel.app

3. Click "Deploy" or auto-deploys
4. Wait for restart
```

---

### Step 5: Connect Frontend to Backend

**In Vercel Dashboard:**

```
1. Go: https://vercel.com
2. Select your Avaahan project
3. Settings → Environment Variables
4. Add new variable:

   Name: VITE_API_URL
   Value: https://avaahan-ideathon.up.railway.app

5. Click Save
6. Go to Deployments
7. Click "Redeploy" on latest build
8. Wait for deployment (2-3 min)
```

**Also update your code (if needed):**

In `src/utils/api-client.js` or wherever you define API URL:

```typescript
// OLD:
const API_URL = 'http://localhost:3001';

// NEW:
const API_URL = process.env.VITE_API_URL || 'https://avaahan-ideathon.up.railway.app';
```

If you update code, commit and push - Vercel auto-redeploys.

---

## ✅ Verify Everything Works

**Test from Frontend:**
```
1. Open your Vercel URL
2. Try to register a team
3. Fill form and click register
4. Should see success
5. Check Supabase dashboard - data should be there
```

**Test Backend Health:**
```
curl https://avaahan-ideathon.up.railway.app/api/health

Should return:
{
  "status": "healthy",
  "database": "connected",
  "version": "2.0.0"
}
```

---

## 🆘 Common Issues

### "Backend URL doesn't work"
```
Check:
1. Railway deployment shows "success"
2. All env variables are set
3. DATABASE_URL is correct
4. Wait 1-2 min for Railway startup
```

### "Can't connect to database"
```
Check:
1. Supabase project is running
2. DATABASE_URL copied correctly (no typos)
3. Password is correct
4. Migrations ran successfully
5. Try running migrations again
```

### "Frontend still uses localhost"
```
Check:
1. VITE_API_URL is set in Vercel
2. Frontend was redeployed
3. Check DevTools (F12) Network tab
4. Look for API URL in request headers
```

### "Admin login fails"
```
Check:
1. Password is: comeletsrise (default)
2. ADMIN_PASSWORD env var is set
3. Backend env variables deployed
4. Try logging in again
```

---

## 📊 Your Deployment URLs

After completing setup:

```
Frontend:     https://your-vercel-domain.vercel.app
Backend:      https://avaahan-ideathon.up.railway.app
Database:     db.supabase.co:5432
Admin Panel:  https://your-vercel-domain.vercel.app/admin
API Health:   https://avaahan-ideathon.up.railway.app/api/health
```

---

## 💰 Costs

| Service | Cost | Notes |
|---------|------|-------|
| Supabase | FREE | 5GB free tier |
| Railway | $5/month | Or free tier with limits |
| Vercel | FREE | Already using |
| **Total** | **$5-10/month** | Very cheap! |

---

## 🔐 Security Checklist

- [ ] Change ADMIN_PASSWORD from "comeletsrise" (for production)
- [ ] Set strong JWT_SECRET (32+ characters)
- [ ] Set strong database password in Supabase
- [ ] Enable Supabase backups
- [ ] Use HTTPS everywhere (automatic with Vercel/Railway)
- [ ] Never commit .env file with secrets
- [ ] Use environment variables for all secrets

---

## 📝 Environment Variables Needed

**For Railway Backend:**
```env
DATABASE_URL=postgresql://postgres:password@db.supabase.co:5432/postgres
PORT=3000
NODE_ENV=production
ADMIN_PASSWORD=comeletsrise
JWT_SECRET=your-secret-key-32-chars-or-more
FRONTEND_URL=https://your-vercel-domain.vercel.app
REGISTRATION_CAPACITY=100
MIN_TEAM_SIZE=2
MAX_TEAM_SIZE=3
ENABLE_RATE_LIMITING=true
ENABLE_ACTIVITY_LOG=true
```

**For Vercel Frontend:**
```env
VITE_API_URL=https://avaahan-ideathon.up.railway.app
```

---

## 🎯 Final Checklist

- [ ] Supabase project created
- [ ] Database migrations run
- [ ] Railway deployment successful
- [ ] Environment variables set
- [ ] Backend URL obtained
- [ ] Vercel env variable added
- [ ] Frontend redeployed
- [ ] Can load frontend
- [ ] Can register team
- [ ] Data in database
- [ ] Admin login works
- [ ] ✅ COMPLETE!

---

## 📞 If You Get Stuck

**Supabase Help:** https://supabase.com/docs  
**Railway Help:** https://docs.railway.app  
**Vercel Help:** https://vercel.com/docs  

**Your Code:** https://github.com/maniratna123roy/avaahan-26-desi-maximalism

---

## 🚀 After Deployment

### Next Steps
1. Test all features (registration, lottery, reports)
2. Invite team to test
3. Monitor Railway logs
4. Set up backups
5. Plan scaling if needed

### Monitoring
- Railway dashboard for logs
- Supabase dashboard for database
- Vercel dashboard for frontend
- Monitor API response times

---

## 💡 Tips

1. **Start with free tiers** - Good for testing
2. **Monitor costs** - Railway has free tier warnings
3. **Set up alerts** - Know if something fails
4. **Keep backups** - Supabase does this automatically
5. **Test before going live** - Verify everything works

---

**Ready to deploy? You got this!** 🚀

---

*Last updated: November 5, 2026*  
*Status: Ready for deployment*  
*Estimated time: 20 minutes*
