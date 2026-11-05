# Backend Development Log - Avaahan '26 Ideathon

## Project Overview
This document tracks all backend development activities for the Avaahan '26 Ideathon platform in simple, easy-to-understand language.

---

## What We're Building

### Current State (Today)
- ✅ Website frontend is ready
- ✅ Team registration form works
- ✅ Admin lottery system ready
- ❌ **No backend yet** - everything stored in browser only
- ❌ Data disappears when browser closes
- ❌ Can't handle more than 100 people at once

### Why We Need a Backend
1. **Save data forever** - Participant information stays safe
2. **Handle many people** - Website won't crash with 100+ registrations
3. **Use on any device** - Users can register from phone, tablet, or laptop
4. **Backup safety** - Information backed up automatically
5. **Admin control** - Organizers can manage registrations easily

---

## What Data We're Collecting

### From Each Participant
- Team name
- Leader phone number
- Member names (2-3 people per team)
- Member emails (each person's college email)
- Academic year (1st, 2nd, 3rd, or 4th year)
- Branch (CSE, ECE, ME, CE, etc.)
- Registration date & time

### Where Data Will Be Stored
| Information | Storage Location | Backup |
|------------|-----------------|--------|
| Team details | PostgreSQL database | Daily automatic backup |
| Member info | PostgreSQL database | Daily automatic backup |
| Lottery results | PostgreSQL database | Daily automatic backup |
| Admin logs | PostgreSQL database | 30-day history |
| Registration history | PostgreSQL database | Complete history |

---

## Backend System Architecture

### Simple Explanation
Think of it like a restaurant:
- **Frontend** = Customer ordering at the counter (website)
- **Backend** = Kitchen that processes orders (server)
- **Database** = Storage where food ingredients are kept (PostgreSQL)
- **Cache** = Memory of frequently ordered items (Redis)

### What Each Part Does

#### 1. Website (Frontend) ✅ READY
- Shows registration form to users
- Collects team information
- Displays lottery results
- Admin dashboard

#### 2. Server (Backend) 🔄 UNDER DEVELOPMENT
Will handle:
- Receiving registration data from website
- Checking if email already registered
- Saving team information safely
- Generating registration IDs
- Managing lottery process
- Providing data to admin dashboard

#### 3. Database (PostgreSQL) 🔄 UNDER DEVELOPMENT
Will store:
- All team information
- All member details
- Lottery assignments
- History of all changes
- Admin accounts
- Registration confirmations

#### 4. Cache (Redis) 🔄 UNDER DEVELOPMENT
Will remember:
- Recently viewed teams list
- Domain statistics
- Currently logged-in admins
- Email validation checks
- Rate limiting counters

#### 5. Backups (Cloud Storage) 🔄 UNDER DEVELOPMENT
Will backup:
- Complete database daily
- 30 days of backups available
- Can restore any point in time
- Protection against data loss

---

## Current Limitations

### Why Website Can Crash Today
| Problem | What Happens | How We'll Fix It |
|---------|-------------|-----------------|
| Too many users | Website gets very slow | Add more servers |
| Data loss | Close browser = lose data | Save to database |
| Duplicate emails | Same email twice possible | Database constraint |
| No backups | No data recovery | Automated daily backups |
| Single device | Can't register on other devices | Cloud database |

---

## Implementation Plan

### Phase 1: Database Setup (Week 1)
**What we're doing:** Creating the storage system

- [ ] Create PostgreSQL database
- [ ] Design data storage structure
- [ ] Create backup system
- [ ] Test data safety

**Simple outcome:** A secure place to store all participant data

---

### Phase 2: Basic Server (Week 2)
**What we're doing:** Build the registration API

- [ ] Create registration endpoint
- [ ] Check for duplicate emails
- [ ] Generate registration IDs
- [ ] Return confirmation to user

**Simple outcome:** Website can submit registrations to server

---

### Phase 3: Advanced Features (Week 3)
**What we're doing:** Add more functionality

- [ ] Member data validation
- [ ] Domain management
- [ ] Lottery administration
- [ ] Export reports

**Simple outcome:** Full admin controls work

---

### Phase 4: Speed & Security (Week 4)
**What we're doing:** Make system fast and safe

- [ ] Speed up database queries
- [ ] Add caching layer (Redis)
- [ ] Prevent spam (rate limiting)
- [ ] Encrypt sensitive data

**Simple outcome:** System handles 100+ people without slowing down

---

### Phase 5: Reliability (Week 5)
**What we're doing:** Make sure nothing breaks

- [ ] Add monitoring (watch system health)
- [ ] Add logging (record what happens)
- [ ] Set up backups (automatic daily)
- [ ] Test disaster recovery (can restore from backup)

**Simple outcome:** If something goes wrong, we know about it and can fix it

---

### Phase 6: Launch (Week 6)
**What we're doing:** Put system in production

- [ ] Final testing
- [ ] Security review
- [ ] Performance testing (with many users)
- [ ] Training for admins
- [ ] Go live!

**Simple outcome:** System is live and working

---

## Technology Stack (What We're Using)

### Server Technology
- **Language:** JavaScript (Node.js)
- **Framework:** Express.js
- **What it does:** Receives requests from website, processes them, sends responses

### Database
- **Type:** PostgreSQL
- **What it does:** Stores all participant and registration data safely
- **Capacity:** Can store millions of records

### Cache System
- **Type:** Redis
- **What it does:** Remembers recently used information for faster access
- **Speed:** Returns data in less than 1 millisecond

### Cloud Hosting
- **Provider:** AWS or DigitalOcean
- **What it does:** Hosts the server and database on the internet
- **Benefit:** Available 24/7, scales automatically with demand

### Monitoring
- **Tools:** Prometheus & Grafana
- **What it does:** Watches system health, shows dashboards
- **Alerts:** Notifies if something is wrong

---

## API Endpoints (How Website Talks to Backend)

### What This Means
An "endpoint" is like a door the website can knock on to ask the server for something.

### Registration Endpoints
```
1. Submit Team Registration
   Website says: "Here's a new team registration"
   Server replies: "Success! Here's your registration ID"

2. Check Email Availability
   Website says: "Is this email already registered?"
   Server replies: "No, it's available" or "Yes, someone already used it"

3. Get Team Details
   Website says: "Show me team ABC123"
   Server replies: "Here's the team information"
```

### Admin Endpoints
```
1. View All Registrations
   Admin says: "Show me all teams"
   Server replies: "Here's the list of 50 teams"

2. Export Data
   Admin says: "Give me a CSV file of all teams"
   Server replies: "Here's the file download"

3. Manage Lottery
   Admin says: "Start the lottery drawing"
   Server replies: "Drawing complete, here are assignments"
```

---

## Security Features

### What We're Protecting
- Email addresses (no spam)
- Phone numbers (no sharing)
- Registration data (private)
- Admin passwords (encrypted)

### How We're Protecting It
- Encrypt all data during transfer (HTTPS)
- Encrypt passwords in database
- Limit wrong password attempts
- Keep automatic audit log of changes
- Regular security backups

---

## Performance Targets

### Speed Goals
- Registration submission: < 1 second
- Getting team list: < 500 milliseconds
- Lottery draw: < 5 seconds
- Page load: < 2 seconds

### Capacity Goals
- Support 100 concurrent users
- Handle 50 simultaneous registrations
- Process 20 registrations per minute
- Store unlimited team data

---

## Common Questions

### Q: What if the website stops working?
**A:** The database keeps all data safe. We can restore from automatic backups from any day in the last 30 days.

### Q: Can users register from their phone?
**A:** Yes! The website is responsive and works on phones, tablets, and computers. All data goes to the backend.

### Q: How do admins access the lottery?
**A:** They log in with password `comeletsrise`. The admin dashboard shows all registrations and allows them to run the lottery.

### Q: What if someone tries to crash the website?
**A:** Rate limiting stops them. We limit to 100 requests per minute per person.

### Q: Where is the data stored?
**A:** In a PostgreSQL database in the cloud. Automatically backed up daily to AWS S3.

### Q: Can we add more teams later?
**A:** Yes! The system is designed to scale. Current limit is 100 teams.

---

## Status Updates

### Today's Status
```
✅ Frontend: Complete and working
✅ Registration form: Working
✅ Admin dashboard: Working
❌ Backend server: Not started
❌ Database: Not started
❌ Backups: Not started
```

### What's Needed
- PostgreSQL database server
- Express.js backend code
- Redis cache server
- Cloud hosting account
- Monitoring tools

---

## Next Steps (For Developers)

1. **Set up database** - Create PostgreSQL instance
2. **Create server** - Write Express.js code
3. **Connect website** - Update frontend to use backend
4. **Test thoroughly** - Make sure everything works
5. **Launch** - Put system in production

---

## Important Notes

- **Capacity:** System can handle 100+ teams comfortably
- **Data Safety:** Daily automatic backups, 30-day history
- **Speed:** Fast enough for everyone to register at once
- **Reliability:** 99.99% uptime target
- **Cost:** About $150-500 per month depending on platform

---

## Contact Information

**For Questions About:**
- **Backend Development:** Ask development team
- **Data Safety:** Ask infrastructure team
- **Registrations:** Check admin dashboard
- **Lottery Issues:** Check logs in monitoring system

---

*Last Updated: November 3, 2026*  
*Current Phase: Pre-development planning*  
*Next Review: When backend development begins*
