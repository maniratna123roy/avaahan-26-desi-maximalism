# Lottery Allocation Fix - Complete Database Sync

## Problem Identified

The lottery allocation system had a **critical bug**: allocations were only saved to **browser localStorage** and **never synced to the backend database**. This caused:

1. ✅ Allocations appeared correctly in the browser
2. ❌ But disappeared when refreshing the page
3. ❌ Total allocated teams didn't match registered teams
4. ❌ Database remained empty despite successful lottery draws

## Root Cause

The lottery system had two functions that performed allocations:

1. **Manual draw** (`admin.lottery.tsx` → `stop()` function)
2. **Auto-allocate** (`admin.teams.tsx` → `handleAutoAllocate()` function)

Both functions:
- Called `confirmAssignment()` or `autoAllocateAllTeams()` to update state
- Called `commit()` to save to **localStorage ONLY**
- **NEVER** called the backend API to persist to database

## Solution Implemented

### 1. Frontend Changes

#### `src/routes/admin.lottery.tsx`
- Added `syncAllocationsToBackend()` function
- Modified `stop()` to call sync after committing to localStorage
- Syncs all confirmed allocations to `/api/allocations/sync` endpoint

#### `src/routes/admin.teams.tsx`
- Added same `syncAllocationsToBackend()` function
- Modified `handleAutoAllocate()` to call sync after committing
- Ensures auto-allocation also persists to database

### 2. Backend Changes

#### `backend/src/routes/assignments.js`
- Added **NEW endpoint**: `POST /api/allocations/sync`
- Accepts array of allocations from frontend
- Clears existing assignments (to avoid duplicates)
- Inserts all confirmed allocations atomically
- Validates team and domain existence
- Creates domains if they don't exist
- Logs activity for audit trail

#### `backend/src/index.js`
- Added `/api/allocations` route alias pointing to `assignmentsRouter`
- Ensures frontend can call `/api/allocations/sync` successfully

### 3. Database Schema

The `assignments` table already exists with columns:
- `id` - UUID primary key
- `team_id` - Foreign key to teams
- `domain_id` - Foreign key to domains
- `confirmed` - Boolean (true when allocation is final)
- `confirmed_at` - Timestamp of confirmation
- `completed` - Boolean (true when draw is complete)
- Unique constraint on `(team_id, domain_id)` prevents duplicates

## How It Works Now

### Manual Lottery Draw (admin.lottery.tsx)

1. Admin selects domain
2. Clicks "START SELECTION" → animation begins
3. Clicks "STOP" → lottery stops
4. **Frontend logic:**
   - Calls `secureSample()` to randomly select teams
   - Calls `confirmAssignment()` to update state
   - Calls `commit()` to save to localStorage
   - **NEW:** Calls `syncAllocationsToBackend()` to persist to database
5. **Backend receives:** `POST /api/allocations/sync` with all allocations
6. **Backend saves:** All allocations to `assignments` table
7. Result: Teams are allocated both locally AND in database ✅

### Auto-Allocate (admin.teams.tsx)

1. Admin clicks "Auto-allocate all teams"
2. **Frontend logic:**
   - Calls `autoAllocateAllTeams()` to distribute teams fairly
   - Calls `commit()` to save to localStorage
   - **NEW:** Calls `syncAllocationsToBackend()` to persist to database
3. **Backend receives:** `POST /api/allocations/sync` with all allocations
4. **Backend saves:** All allocations to `assignments` table
5. Result: All teams distributed fairly AND saved to database ✅

## Fair Distribution Algorithm

The `drawSizeFor()` function in `src/lib/logic.ts` ensures fair distribution:

```typescript
// Example: 63 teams across 10 domains
// Base per domain: Math.floor(63 / 10) = 6 teams
// Remainder: 63 % 10 = 3 teams
// Distribution: 7 domains get 6 teams, 3 domains get 7 teams
// Total: (7 × 6) + (3 × 7) = 42 + 21 = 63 ✅
```

## API Endpoint Details

### `POST /api/allocations/sync`

**Request Body:**
```json
{
  "allocations": [
    {
      "teamId": "uuid-here",
      "domainId": "uuid-here",
      "domainLabel": "Web Development",
      "confirmedAt": "2026-11-03T12:00:00.000Z"
    },
    ...
  ]
}
```

**Response:**
```json
{
  "message": "Allocations synced successfully",
  "count": 63,
  "timestamp": "2026-11-03T12:00:00.000Z"
}
```

**Behavior:**
- Clears ALL existing assignments (fresh sync)
- Validates each team exists
- Creates domains if missing
- Inserts allocations atomically (transaction)
- Logs activity for audit trail
- Returns count of synced allocations

## Testing Checklist

After deploying these changes:

1. **Test Manual Lottery:**
   - [ ] Go to `/admin/lottery`
   - [ ] Select a domain
   - [ ] Click "START SELECTION"
   - [ ] Click "STOP"
   - [ ] Verify success message
   - [ ] Refresh page → allocations should persist ✅
   - [ ] Check database → assignments table should have rows ✅

2. **Test Auto-Allocate:**
   - [ ] Go to `/admin/teams`
   - [ ] Click "Auto-allocate all teams"
   - [ ] Verify success message
   - [ ] Refresh page → all teams should remain allocated ✅
   - [ ] Check database → assignments table should have all 63 teams ✅

3. **Test Fair Distribution:**
   - [ ] Count teams per domain
   - [ ] Verify each domain has 6-7 teams (for 63 teams / 10 domains)
   - [ ] Sum should equal total registered teams ✅

4. **Test Database Query:**
   ```sql
   -- Count allocations per domain
   SELECT 
     d.name as domain,
     COUNT(a.id) as team_count
   FROM assignments a
   JOIN domains d ON a.domain_id = d.id
   WHERE a.completed = true
   GROUP BY d.name
   ORDER BY team_count DESC;
   
   -- Should show each domain with 6-7 teams
   -- Total should be 63
   ```

## Files Modified

### Frontend
- ✅ `src/routes/admin.lottery.tsx` - Added `syncAllocationsToBackend()`
- ✅ `src/routes/admin.teams.tsx` - Added `syncAllocationsToBackend()`

### Backend
- ✅ `backend/src/routes/assignments.js` - Added `/sync` endpoint
- ✅ `backend/src/index.js` - Added `/api/allocations` route alias

## Deployment Steps

1. **Push changes to Git:**
   ```bash
   git add .
   git commit -m "Fix: Sync lottery allocations to database"
   git push origin main
   ```

2. **Render backend will auto-deploy** (connected to Git)

3. **Vercel frontend will auto-deploy** (connected to Git)

4. **Verify deployment:**
   - Backend: https://avaahan-26-desi-maximalism.onrender.com/api/health
   - Frontend: https://avaahan-26-ideathon.vercel.app/

5. **Test end-to-end flow** (see Testing Checklist above)

## Expected Outcome

✅ **Before:** Allocations disappeared on refresh  
✅ **After:** Allocations persist permanently in database

✅ **Before:** Sum of allocated teams ≠ total registered teams  
✅ **After:** Sum of allocated teams = total registered teams (63)

✅ **Before:** Database empty despite lottery draws  
✅ **After:** Database contains all confirmed allocations

---

**Status:** ✅ READY FOR DEPLOYMENT  
**Priority:** 🔥 CRITICAL - Fixes core functionality  
**Impact:** All lottery allocations now persist correctly
