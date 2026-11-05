# Backend Implementation Plan - Avaahan '26 Ideathon

## Overview
Building a Node.js + Express backend with PostgreSQL to centralize all registration data, replacing browser-only localStorage with a persistent, shared database.

**Goal:** Every team registration is stored server-side, visible to all users/devices, accessible from anywhere.

---

## Phase Timeline

### Phase 1: Foundation (2-3 hours)
- [ ] Set up Node.js + Express server
- [ ] Configure PostgreSQL database (local dev + Supabase for production)
- [ ] Create database schema (teams, members, assignments, domains)
- [ ] Implement middleware (CORS, authentication, error handling)
- [ ] Health check endpoint

**Deliverable:** Server running locally on `http://localhost:3001`, database connected, basic endpoints working.

---

### Phase 2: Core Registration API (3-4 hours)
- [ ] `POST /api/teams` - Register a new team
  - Accept: `{ teamName, leaderPhone, members[] }`
  - Return: `{ teamId, registrationId }`
  - Validation: team size 2-3, cap at 100
- [ ] `GET /api/teams` - Fetch all registered teams
  - Return: `Team[]` with full member details
  - Public endpoint (no auth needed for registration day)
- [ ] `GET /api/teams/:id` - Get single team details
- [ ] `PUT /api/teams/:id` - Update team (admin only)
- [ ] `DELETE /api/teams/:id` - Delete team (admin only)

**Deliverable:** Frontend can register teams and see shared list across all browsers.

---

### Phase 3: Admin Authentication & Control (2 hours)
- [ ] Admin login endpoint (`POST /api/admin/login`)
  - Password: `comeletsrise` (hardcoded for now)
  - Return: JWT token
- [ ] Admin middleware to verify JWT
- [ ] Admin-only endpoints for team management (edit, delete, bulk export)
- [ ] Rate limiting on login (prevent brute force)

**Deliverable:** Only authenticated admins can modify data; public can only register.

---

### Phase 4: Lottery & Assignments (2-3 hours)
- [ ] `GET /api/domains` - Fetch all domains
- [ ] `POST /api/assignments/draw` - Run lottery draw
  - Allocate teams to domains randomly
  - Respect domain capacity (2 teams per domain)
  - Return: all assignments
- [ ] `GET /api/assignments` - Fetch all assignments
- [ ] `PUT /api/assignments/:id/confirm` - Mark assignment as confirmed
- [ ] Prevent duplicate draws (one draw per session)

**Deliverable:** Admin can run lottery, results persistent in database.

---

### Phase 5: Data Export & Reporting (1-2 hours)
- [ ] `GET /api/admin/export/csv` - Export teams as CSV
  - Columns: Registration ID, Team Name, Leader Phone, Members, Emails, Academic Years, Branches
- [ ] `GET /api/admin/stats` - Summary stats
  - Total teams, teams per domain, attendance by branch/year
- [ ] `GET /api/admin/activity` - Audit log of all actions

**Deliverable:** Admin can export all data for records.

---

### Phase 6: Frontend Integration (2-3 hours)
- [ ] Update `TeamForm.tsx` to call `POST /api/teams` instead of localStorage
- [ ] Update admin dashboard to fetch from `GET /api/teams`
- [ ] Update lottery to call `POST /api/assignments/draw`
- [ ] Remove localStorage persistence (keep as fallback for offline)
- [ ] Add error handling for network failures
- [ ] Show real-time team count from server

**Deliverable:** Full frontend↔backend integration, no more localStorage silos.

---

### Phase 7: Deployment & Production Ready (1-2 hours)
- [ ] Deploy backend to Heroku / Railway / DigitalOcean
- [ ] Set up Supabase PostgreSQL (or cloud DB alternative)
- [ ] Environment variables (.env) for DB credentials
- [ ] Add logging & error tracking
- [ ] HTTPS enforcement
- [ ] Database backups

**Deliverable:** Live backend, frontend points to production server.

---

## Database Schema

```sql
-- Teams Table
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  leader_phone VARCHAR(20) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Members Table
CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  branch VARCHAR(50) NOT NULL,
  is_leader BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Domains Table
CREATE TABLE domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  description TEXT,
  capacity INT DEFAULT 2,
  active BOOLEAN DEFAULT TRUE,
  display_order INT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Assignments (Lottery Results)
CREATE TABLE assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  domain_id UUID NOT NULL REFERENCES domains(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending, confirmed, revoked
  confirmed_at TIMESTAMP,
  draw_id UUID, -- links to a specific draw session
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Audit Log
CREATE TABLE activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action VARCHAR(50) NOT NULL,
  entity_type VARCHAR(50),
  entity_id UUID,
  details JSONB,
  ip_address INET,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_teams_registration_id ON teams(registration_id);
CREATE INDEX idx_members_team_id ON members(team_id);
CREATE INDEX idx_assignments_team_id ON assignments(team_id);
CREATE INDEX idx_assignments_domain_id ON assignments(domain_id);
CREATE INDEX idx_activity_created_at ON activity(created_at);
```

---

## API Endpoints Reference

| Method | Endpoint | Auth | Purpose |
|--------|----------|------|---------|
| POST | `/api/teams` | None | Register new team |
| GET | `/api/teams` | None | List all teams |
| GET | `/api/teams/:id` | None | Get team details |
| PUT | `/api/teams/:id` | Admin | Update team |
| DELETE | `/api/teams/:id` | Admin | Delete team |
| POST | `/api/admin/login` | None | Admin login |
| GET | `/api/domains` | None | List domains |
| POST | `/api/assignments/draw` | Admin | Run lottery |
| GET | `/api/assignments` | None | Get all assignments |
| PUT | `/api/assignments/:id/confirm` | Admin | Confirm assignment |
| GET | `/api/admin/export/csv` | Admin | Export data |
| GET | `/api/admin/stats` | Admin | Get statistics |
| GET | `/api/health` | None | Health check |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js (v18+) |
| Framework | Express.js |
| Database | PostgreSQL (Supabase for cloud) |
| Auth | JWT + hardcoded admin password |
| Validation | Zod / Joi |
| Logging | Winston / Pino |
| Testing | Jest + Supertest |
| Deployment | Heroku / Railway |

---

## Environment Variables (`.env`)

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/ideathon

# Server
PORT=3001
NODE_ENV=development

# Admin
ADMIN_PASSWORD=comeletsrise
JWT_SECRET=your-secret-key-here

# CORS
FRONTEND_URL=http://localhost:5173

# Event Config
REGISTRATION_CAPACITY=100
MIN_TEAM_SIZE=2
MAX_TEAM_SIZE=3
```

---

## Estimated Timeline
- **Phase 1:** 2-3 hours
- **Phase 2:** 3-4 hours
- **Phase 3:** 2 hours
- **Phase 4:** 2-3 hours
- **Phase 5:** 1-2 hours
- **Phase 6:** 2-3 hours
- **Phase 7:** 1-2 hours

**Total: ~16-20 hours** (can be done over 2-3 days with focused work)

---

## Success Criteria
- ✅ Backend running locally & in production
- ✅ All team registrations stored in PostgreSQL
- ✅ Frontend shows same data across all browsers/devices
- ✅ Admin can manage teams & run lottery
- ✅ Data persists after browser refresh
- ✅ Export functionality working
- ✅ No data loss on deployment

---

## Next Steps
1. Create `/backend` directory with Node.js + Express setup
2. Initialize PostgreSQL connection
3. Create database schema
4. Implement Phase 1 endpoints
5. Test with Postman/curl
6. Integrate frontend
