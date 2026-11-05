# Avaahan Ideathon - Complete API Reference (Phases 1-7)

## Base URL
```
http://localhost:3001/api
```

## Authentication
Most endpoints use JWT token. Include in header:
```
Authorization: Bearer <token>
```

---

## Phase 1: Core Endpoints

### Health Check
```
GET /health
No auth required
Response: { status, timestamp, database, environment }
```

### Teams - Public Endpoints

#### Register Team
```
POST /teams
No auth required

Body:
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

Response 201:
{
  "teamId": "uuid",
  "registrationId": "AVH-IDEA-0001",
  "message": "Team registered successfully"
}
```

#### List Teams
```
GET /teams?page=1&limit=50&sort=created_at&order=DESC
No auth required

Response:
{
  "teams": [...],
  "pagination": {
    "current": 1,
    "limit": 50,
    "total": 100,
    "pages": 2
  }
}
```

#### Get Single Team
```
GET /teams/:id
No auth required

Response:
{
  "id": "uuid",
  "registration_id": "AVH-IDEA-0001",
  "name": "Team Alpha",
  "leader_phone": "9876543210",
  "members": [...]
}
```

#### Get Teams Count
```
GET /teams/count/all
No auth required

Response:
{
  "registered": 45,
  "capacity": 100,
  "available": 55
}
```

---

## Phase 2: Enhanced Team Management

### Update Team
```
PUT /teams/:id
Auth required (admin)

Body: (all optional)
{
  "teamName": "New Name",
  "leaderPhone": "9876543210",
  "members": [...]
}

Response:
{ "message": "Team updated successfully" }
```

### Delete Team
```
DELETE /teams/:id
Auth required (admin)

Response:
{ "message": "Team deleted successfully" }
```

---

## Phase 3: Admin Authentication & Management

### Admin Login
```
POST /admin/login
No auth required

Body:
{
  "adminId": "default",
  "password": "comeletsrise"
}

Response 200:
{
  "token": "jwt_token",
  "refreshToken": "refresh_token",
  "admin": {
    "id": "admin_id",
    "name": "Admin",
    "role": "admin",
    "email": "admin@ideathon.local"
  },
  "expiresIn": 86400
}
```

### Refresh Token
```
POST /admin/refresh
No auth required

Body:
{
  "refreshToken": "refresh_token"
}

Response:
{
  "token": "new_jwt_token",
  "expiresIn": 86400
}
```

### Change Password
```
POST /admin/change-password
Auth required

Body:
{
  "currentPassword": "old_password",
  "newPassword": "new_password"
}

Response:
{ "message": "Password changed successfully" }
```

### Create New Admin (Phase 3)
```
POST /admin/create
Auth required (super-admin only)

Body:
{
  "name": "John Admin",
  "email": "john@ideathon.local",
  "role": "admin",
  "password": "strong_password"
}

Response 201:
{
  "id": "uuid",
  "name": "John Admin",
  "email": "john@ideathon.local",
  "role": "admin"
}
```

### List All Admins
```
GET /admin/admins
Auth required (super-admin only)

Response:
{
  "admins": [...],
  "count": 3
}
```

### Get Statistics
```
GET /admin/stats
Auth required

Response:
{
  "teams": 45,
  "members": 120,
  "assignments": 45,
  "branches": [
    { "branch": "CSE", "count": 40 },
    { "branch": "ECE", "count": 30 }
  ],
  "academicYears": [
    { "academic_year": "2nd Year", "count": 60 }
  ],
  "domains": [
    { "id": "uuid", "name": "Web", "team_count": 5 }
  ]
}
```

### Get All Teams (Admin)
```
GET /admin/teams
Auth required

Response:
{
  "teams": [...],
  "count": 45
}
```

### Activity Log
```
GET /admin/activity?limit=100&offset=0
Auth required (admin/super-admin)

Response:
{
  "activities": [...],
  "total": 1000,
  "limit": 100,
  "offset": 0
}
```

### Export to CSV
```
GET /admin/export/csv
Auth required

Response: CSV file download
```

### Delete Team (Admin)
```
DELETE /admin/teams/:id
Auth required

Response:
{ "message": "Team deleted successfully" }
```

---

## Phase 4: Lottery & Assignments

### Run Lottery Draw
```
POST /assignments/draw
Auth required (admin/super-admin)

Response 201:
{
  "message": "Lottery draw completed",
  "assigned": 45,
  "total": 45,
  "timestamp": "2024-01-01T12:00:00Z"
}
```

### Get Assignments
```
GET /assignments
No auth required

Response:
{
  "assignments": [
    {
      "id": "uuid",
      "team_id": "uuid",
      "registration_id": "AVH-IDEA-0001",
      "team_name": "Team Alpha",
      "domain_id": "uuid",
      "domain_name": "Web Development",
      "confirmed": false,
      "confirmed_at": null
    }
  ],
  "count": 45
}
```

### Get Draw Status
```
GET /assignments/draw/status
No auth required

Response:
{
  "drawn": true,
  "totalAssignments": 45,
  "confirmedCount": 30,
  "lastDraw": "2024-01-01T12:00:00Z",
  "confirmationRate": 67
}
```

### Confirm Assignment
```
POST /assignments/:id/confirm
No auth required

Response:
{
  "message": "Assignment confirmed",
  "confirmationToken": "token",
  "confirmedAt": "2024-01-01T12:00:00Z"
}
```

### Get Team Assignment
```
GET /assignments/team/:teamId
No auth required

Response:
{
  "id": "uuid",
  "team_id": "uuid",
  "team_name": "Team Alpha",
  "domain_id": "uuid",
  "domain_name": "Web Development",
  "description": "...",
  "confirmed": false,
  "confirmed_at": null
}
```

### Get Domain Teams
```
GET /assignments/domain/:domainId
No auth required

Response:
{
  "domain": "uuid",
  "teams": [...],
  "count": 5
}
```

### Clear Assignments
```
DELETE /assignments/clear
Auth required (admin/super-admin)

Response:
{
  "message": "All assignments cleared",
  "clearedCount": 45
}
```

---

## Phase 5: Data Export & Reporting

### Advanced Statistics
```
GET /reporting/stats/advanced
Auth required

Response:
{
  "teamStats": {
    "total": 45,
    "last_24h": 5,
    "last_7d": 20,
    "last_30d": 40
  },
  "memberStats": {
    "total": 120,
    "unique_teams": 45,
    "leaders": 45
  },
  "branchDistribution": [
    { "branch": "CSE", "count": 40, "percentage": 33.33 }
  ],
  "yearDistribution": [...],
  "domainUtilization": [...],
  "registrationGrowth": [...]
}
```

### Export Excel
```
GET /reporting/export/excel
Auth required

Response: XLSX file download
(Contains: Teams, Members, Statistics, Domains sheets)
```

### Export Detailed CSV
```
GET /reporting/export/csv/detailed
Auth required

Response: CSV file download (detailed format)
```

### Activity Report
```
GET /reporting/activity?startDate=2024-01-01&endDate=2024-01-31&action=team_registered
Auth required (admin/super-admin)

Response:
{
  "activities": [...],
  "count": 50
}
```

### Domains Report
```
GET /reporting/domains/report
Auth required

Response:
{
  "domains": [
    {
      "id": "uuid",
      "name": "Web Development",
      "capacity": 2,
      "allocated_teams": 5,
      "confirmed_teams": 3,
      "utilization_percent": 250,
      "teams": [...]
    }
  ],
  "totalDomains": 10
}
```

---

## Phase 6: Domains Management

### List Domains
```
GET /domains
No auth required

Response:
{
  "domains": [
    {
      "id": "uuid",
      "name": "Web Development",
      "description": "...",
      "capacity": 2,
      "created_at": "2024-01-01T00:00:00Z"
    }
  ],
  "count": 10
}
```

### Get Single Domain
```
GET /domains/:id
No auth required

Response: Single domain object
```

### Create Domain
```
POST /domains
Auth required (admin/super-admin)

Body:
{
  "name": "New Domain",
  "description": "Description",
  "capacity": 5
}

Response 201: Domain object
```

### Update Domain
```
PUT /domains/:id
Auth required (admin/super-admin)

Body: (all optional)
{
  "name": "New Name",
  "description": "New Description",
  "capacity": 10
}

Response: Updated domain object
```

### Delete Domain
```
DELETE /domains/:id
Auth required (admin/super-admin)

Response:
{ "message": "Domain deleted successfully" }
```

---

## Error Responses

### 400 Bad Request
```json
{
  "error": "Validation failed",
  "details": [
    { "path": "email", "message": "Invalid email" }
  ]
}
```

### 401 Unauthorized
```json
{
  "error": "Invalid or expired token"
}
```

### 403 Forbidden
```json
{
  "error": "Insufficient permissions"
}
```

### 404 Not Found
```json
{
  "error": "Team not found"
}
```

### 409 Conflict
```json
{
  "error": "Email already registered"
}
```

### 429 Too Many Requests
```json
{
  "error": "Too many requests",
  "retryAfter": 60
}
```

### 503 Service Unavailable
```json
{
  "error": "Database connection failed",
  "statusCode": 503
}
```

---

## Rate Limiting

- General: 100 requests/minute per IP
- Login: 5 attempts/15 minutes per IP
- Adjust in `.env` as needed

---

## Frontend Integration (Phase 6)

### JavaScript Client
```javascript
import IdeathonApiClient from './api-client.js';

const api = new IdeathonApiClient();

// Register team
await api.registerTeam(teamData);

// Login
await api.login('default', 'comeletsrise');

// Draw lottery
await api.drawLottery();

// Export
await api.exportExcel();
```

### React Hook
```javascript
import { useIdeathonApi } from './useIdeathonApi.js';

function MyComponent() {
  const { login, registerTeam, loading, error } = useIdeathonApi();
  // Use in component
}
```

---

## Status Codes

| Code | Meaning |
|------|---------|
| 200 | OK |
| 201 | Created |
| 204 | No Content |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict |
| 429 | Too Many Requests |
| 500 | Server Error |
| 503 | Service Unavailable |

---

## Pagination

```
GET /teams?page=1&limit=50&sort=created_at&order=DESC

Query Parameters:
- page: Page number (default 1)
- limit: Records per page (default 50, max 100)
- sort: Sort column (created_at, name, registration_id)
- order: ASC or DESC (default DESC)
```

---

## Complete Feature Matrix

| Feature | Phase | Status |
|---------|-------|--------|
| Team Registration | 1 | ✅ |
| Team Management (PUT/DELETE) | 2 | ✅ |
| Multi-admin Support | 3 | ✅ |
| Rate Limiting | 3 | ✅ |
| Lottery Draw | 4 | ✅ |
| Assignment Confirmation | 4 | ✅ |
| Excel Export | 5 | ✅ |
| Advanced Statistics | 5 | ✅ |
| API Client | 6 | ✅ |
| React Hooks | 6 | ✅ |
| Logging & Monitoring | 7 | ✅ |
| Production Configs | 7 | ✅ |

---

**API Version:** 2.0.0
**Last Updated:** Phase 7 Complete
**Status:** Production Ready ✅
