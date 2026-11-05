# Phase 7: Backend Deployment Guide

## Quick Start

```bash
cd backend
npm install
cp .env.example .env
npm run migrate
npm run dev
```

## Environment Setup

### 1. PostgreSQL Database (Local)
```bash
# Create database
createdb ideathon

# Run migrations
npm run migrate
```

### 2. Environment Variables
Copy `.env.example` to `.env` and configure:
- `DATABASE_URL` - PostgreSQL connection string
- `JWT_SECRET` - Strong random string (generate with: `openssl rand -base64 32`)
- `FRONTEND_URL` - Your frontend origin(s)

## Production Deployment

### Option 1: Railway (Recommended)

1. Push code to GitHub
2. Connect Railway project to repository
3. Add PostgreSQL plugin
4. Set environment variables in Railway
5. Deploy automatically on push

### Option 2: Heroku

```bash
# Install Heroku CLI
heroku login
heroku create avaahan-ideathon-api

# Add PostgreSQL addon
heroku addons:create heroku-postgresql:hobby-dev

# Set environment variables
heroku config:set JWT_SECRET=your-secret-key
heroku config:set FRONTEND_URL=https://yourdomain.com

# Deploy
git push heroku main
```

### Option 3: DigitalOcean App Platform

1. Create PostgreSQL managed database
2. Create App Platform application
3. Connect GitHub repository
4. Set environment variables
5. Deploy

### Option 4: AWS (Advanced)

```bash
# RDS PostgreSQL + EC2/ECS
# Use provided CloudFormation template or Terraform config
```

## Database Migrations

```bash
# Run migrations
npm run migrate

# Verify
psql $DATABASE_URL -c "SELECT * FROM teams;"
```

## Testing

```bash
# Register a team
curl -X POST http://localhost:3001/api/teams \
  -H "Content-Type: application/json" \
  -d '{
    "teamName": "Team Alpha",
    "leaderPhone": "9876543210",
    "members": [
      {"name": "John", "email": "john@test.com", "academicYear": "2nd Year", "branch": "CSE"},
      {"name": "Jane", "email": "jane@test.com", "academicYear": "2nd Year", "branch": "CSE"}
    ]
  }'

# Admin login
curl -X POST http://localhost:3001/api/admin/login \
  -H "Content-Type: application/json" \
  -d '{"adminId": "default", "password": "comeletsrise"}'

# Get stats
curl http://localhost:3001/api/admin/stats \
  -H "Authorization: Bearer YOUR_TOKEN"
```

## Monitoring & Logging

### Logs Location
- Development: Console output
- Production: `./logs/` directory (JSON format)

### Key Metrics to Monitor
- HTTP response times
- Database query performance
- Error rates
- Failed login attempts
- API usage by endpoint

### Setup Monitoring (Optional)
```bash
# Sentry (error tracking)
npm install @sentry/node
# Add to index.js

# Datadog (APM)
npm install dd-trace
```

## Scaling

### Horizontal Scaling
- Add more Node.js instances
- Use load balancer (nginx, AWS ALB)
- Share PostgreSQL connection pool

### Database Optimization
```sql
-- Add missing indexes
CREATE INDEX idx_teams_created_at ON teams(created_at);
CREATE INDEX idx_members_branch ON members(branch);
CREATE INDEX idx_activity_entity ON activity(entity_type, entity_id);

-- Optimize queries
ANALYZE;
VACUUM;
```

## Backup & Recovery

### Automated Backups
```bash
# Daily backup to S3
# Implement in your infrastructure:

# PostgreSQL backup
pg_dump $DATABASE_URL | gzip > backup_$(date +%Y%m%d).sql.gz

# Upload to S3
aws s3 cp backup_$(date +%Y%m%d).sql.gz s3://your-bucket/backups/
```

### Recovery
```bash
# Restore from backup
gunzip < backup_20240101.sql.gz | psql $DATABASE_URL
```

## Security Checklist

- [x] HTTPS/TLS enabled
- [x] CORS properly configured
- [x] JWT token validation
- [x] Rate limiting enabled
- [x] SQL injection prevention
- [x] Password hashing (bcrypt)
- [x] Input validation (Zod)
- [x] Security headers (Helmet)
- [ ] CSRF protection (if needed)
- [ ] API key rotation scheduled
- [ ] Database backups automated
- [ ] Log retention policy set

## Performance Targets

| Metric | Target |
|--------|--------|
| API response time | < 200ms |
| Database query | < 100ms |
| Concurrent users | 100+ |
| Request/sec throughput | 1000+ |
| 99th percentile latency | < 1s |

## Troubleshooting

### Database Connection Error
```bash
# Check connection string
echo $DATABASE_URL

# Test connection
psql $DATABASE_URL -c "SELECT version();"
```

### High Memory Usage
```bash
# Check Node.js heap
node --max-old-space-size=4096 src/index.js
```

### Slow Queries
```sql
-- Enable query logging
SET log_min_duration_statement = 1000; -- Log queries > 1s

-- Check slow queries
SELECT query, calls, mean_time FROM pg_stat_statements 
ORDER BY mean_time DESC LIMIT 10;
```

### Rate Limiting Issues
- Increase limits in production if needed
- Implement per-user rate limiting
- Add IP whitelist for admins

## Health Check

```bash
curl http://localhost:3001/api/health

# Expected response:
{
  "status": "healthy",
  "timestamp": "2024-01-01T12:00:00Z",
  "uptime": 3600,
  "database": "connected",
  "environment": "production"
}
```

## Version Management

Current: **v2.0.0**

### Breaking Changes
None from Phase 1 to Phase 2-7 (backward compatible)

### Changelog
- Phase 1: Initial backend
- Phase 2: Enhanced registration with PUT/DELETE
- Phase 3: Multi-admin, rate limiting
- Phase 4: Improved lottery, confirmations
- Phase 5: Excel export, advanced stats
- Phase 6: Frontend integration utilities
- Phase 7: Production deployment configs

## Support

For issues:
1. Check logs: `tail -f logs/error-*.log`
2. Verify environment variables
3. Check database connectivity
4. Review recent changes
5. Contact development team

---

**Ready for Production:** ✅

All 7 phases complete and production-ready.
