# Avaahan '26 Ideathon - Backend API

Node.js + Express backend for team registration, lottery allocation, and admin management.

## Quick Start

### 1. Prerequisites
- Node.js 18+
- PostgreSQL 12+ (local or cloud)
- npm

### 2. Setup

#### Install dependencies
```bash
cd backend
npm install
```

#### Configure environment
```bash
cp .env.example .env
```

Edit `.env` with your database URL:
```env
DATABASE_URL=postgresql://user:password@localhost:5432/ideathon
JWT_SECRET=your-secret-key-here
ADMIN_PASSWORD=comeletsrise
FRONTEND_URL=http://localhost:5173
```

#### Setup database
```bash
npm run migrate
```

This creates all tables and inserts 10 default domains.

### 3. Run the server

**Development (with auto-reload):**
```bash
npm run dev
```

**Production:**
```bash
npm start
```

Server runs on `http://localhost:3001`

## API Endpoints

### Registration (Public)
- `POST /api/teams` - Register new team
  ```json
  {
    "teamName": "Team Alpha",
    "leaderPhone": "9876543210",
    "members": [
      {
        "name": "John Doe",
        "email": "john@college.edu",
        "academicYear": "2nd Year",
        "branch": "CSE"
      },
      {
        "name": "Jane Smith",
        "email": "jane@college.edu",
        "academicYear": "2nd Year",
        "branch": "CSE"
      }
    ]
  }
  ```

- `GET /api/teams` - List all teams
- `GET /api/teams/:id` - Get single team
- `GET /api/teams/count/all` - Get registration count

### Domains
- `GET /api/domains` - List all domains
- `GET /api/domains/:id` - Get single domain

### Lottery (Admin)
- `POST /api/admin/login` - Get JWT token
  ```json
  { "password": "comeletsrise" }
  ```

- `POST /api/assignments/draw` - Run lottery draw
  - **Requires:** JWT token in `Authorization: Bearer <token>`
  
- `GET /api/assignments` - List all assignments
- `GET /api/assignments/draw/status` - Check draw status
- `DELETE /api/assignments/clear` - Clear all assignments

### Admin Management (Admin)
- `GET /api/admin/stats` - Get statistics
- `GET /api/admin/teams` - Get all teams (admin view)
- `DELETE /api/admin/teams/:id` - Delete team
- `GET /api/admin/export/csv` - Export as CSV
- `GET /api/admin/activity` - Audit log

### Health
- `GET /api/health` - Server & database status

## Database Schema

### Teams
- `id` (UUID)
- `registration_id` (VARCHAR unique)
- `name` (VARCHAR)
- `leader_phone` (VARCHAR)
- `created_at` (TIMESTAMP)

### Members
- `id` (UUID)
- `team_id` (FK → teams)
- `name` (VARCHAR)
- `email` (VARCHAR)
- `academic_year` (VARCHAR)
- `branch` (VARCHAR)
- `is_leader` (BOOLEAN)

### Domains
- `id` (UUID)
- `name` (VARCHAR)
- `description` (TEXT)
- `capacity` (INT)
- `active` (BOOLEAN)
- `display_order` (INT)

### Assignments
- `id` (UUID)
- `team_id` (FK → teams)
- `domain_id` (FK → domains)
- `status` (VARCHAR: pending, confirmed, revoked)
- `draw_id` (UUID)
- `confirmed_at` (TIMESTAMP)

### Activity (Audit Log)
- `id` (UUID)
- `action` (VARCHAR)
- `entity_type` (VARCHAR)
- `entity_id` (UUID)
- `details` (JSONB)
- `created_at` (TIMESTAMP)

## Testing with curl

```bash
# Check health
curl http://localhost:3001/api/health

# Get all teams
curl http://localhost:3001/api/teams

# Register a team
curl -X POST http://localhost:3001/api/teams \
  -H "Content-Type: application/json" \
  -d '{
    "teamName": "Team Alpha",
    "leaderPhone": "9876543210",
    "members": [
      {"name": "John", "email": "john@example.com", "academicYear": "2nd Year", "branch": "CSE"},
      {"name": "Jane", "email": "jane@example.com", "academicYear": "2nd Year", "branch": "CSE"}
    ]
  }'

# Admin login
curl -X POST http://localhost:3001/api/admin/login \
  -H "Content-Type: application/json" \
  -d '{"password": "comeletsrise"}'

# Run lottery (requires token)
curl -X POST http://localhost:3001/api/assignments/draw \
  -H "Authorization: Bearer <JWT_TOKEN>"

# Get stats
curl http://localhost:3001/api/admin/stats \
  -H "Authorization: Bearer <JWT_TOKEN>"

# Export CSV
curl http://localhost:3001/api/admin/export/csv \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  > teams.csv
```

## Deployment

### Using Railway.app (Recommended)
1. Push code to GitHub
2. Connect Railway to GitHub repo
3. Add PostgreSQL plugin
4. Set environment variables
5. Deploy

### Using Heroku
```bash
heroku login
heroku create your-app-name
heroku addons:create heroku-postgresql
git push heroku main
```

### Using DigitalOcean
1. Create PostgreSQL database
2. Deploy Node.js app to App Platform
3. Add DATABASE_URL to environment

## Troubleshooting

**Database connection failed**
- Check `DATABASE_URL` in `.env`
- Ensure PostgreSQL is running
- Verify network access to database

**Port 3001 already in use**
```bash
PORT=3002 npm run dev
```

**Migration errors**
```bash
# Reset database (careful!)
psql $DATABASE_URL -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
npm run migrate
```

## Next Steps

- [ ] Frontend integration (connect React app)
- [ ] Add rate limiting
- [ ] Setup logging (Winston/Pino)
- [ ] Add WebSocket for real-time updates
- [ ] Implement email notifications
- [ ] Add backup/restore endpoints
