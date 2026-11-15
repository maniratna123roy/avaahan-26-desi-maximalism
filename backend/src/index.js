import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { createPool } from "./db/pool.js";
import { health } from "./routes/health.js";
import { teamsRouter } from "./routes/teams.js";
import { adminRouter } from "./routes/admin.js";
import { assignmentsRouter } from "./routes/assignments.js";
import { domainsRouter } from "./routes/domains.js";
import { reportingRouter } from "./routes/reporting.js";
import { settingsRouter } from "./routes/settings.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { logger } from "./utils/logger.js";
import { createRateLimiter } from "./middleware/rateLimiter.js";
import { runStartupMigrations } from "./db/startupMigrations.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize database pool
const pool = createPool();

// Store pool in app for use in routes
app.locals.pool = pool;

// Run migrations on startup (for Render free tier without shell access)
runStartupMigrations(pool).catch((err) => {
  logger.error("Startup migrations failed", { error: err.message });
  // Don't exit - let app start anyway, migrations might have already run
});

// Security middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: ["'self'", "https://avaahan-26-desi-maximalism.onrender.com"],
      },
    },
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true,
    },
  }),
);

// CORS configuration - allow multiple origins
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());
// Also allow common localhost/development origins
allowedOrigins.push("http://localhost:5173", "http://localhost:3000", "http://localhost:3001");
// Remove duplicates
const uniqueOrigins = [...new Set(allowedOrigins)];

app.use(
  cors({
    origin: uniqueOrigins,
    credentials: true,
  }),
);
app.use(express.json({ limit: "10mb" }));

// Rate limiting (Phase 3)
const generalLimiter = createRateLimiter(100, 60 * 1000);
app.use(generalLimiter);

// Response sanitization - remove detailed error messages and sensitive data
app.use((req, res, next) => {
  const originalJson = res.json;
  res.json = function (data) {
    // Set security headers
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-XSS-Protection", "1; mode=block");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:;",
    );

    return originalJson.call(this, data);
  };
  next();
});

// Health check
app.get("/api/health", health);

// Diagnostic endpoint (temporary for debugging)
app.get("/api/diagnostic", async (req, res) => {
  const pool = req.app.locals.pool;

  // Parse DATABASE_URL to extract connection details
  let dbHost = "unknown";
  let dbPort = "unknown";
  let isPooler = false;

  if (process.env.DATABASE_URL) {
    try {
      const url = new URL(process.env.DATABASE_URL);
      dbHost = url.hostname;
      dbPort = url.port || "5432";
      isPooler = url.searchParams.has("pgbouncer") || dbPort === "6543";
    } catch (e) {
      // Invalid URL format
    }
  }

  const diagnostics = {
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    port: process.env.PORT,
    databaseUrl: process.env.DATABASE_URL
      ? `${process.env.DATABASE_URL.substring(0, 30)}...`
      : "MISSING",
    databaseUrlLength: process.env.DATABASE_URL ? process.env.DATABASE_URL.length : 0,
    databaseHost: dbHost,
    databasePort: dbPort,
    usingConnectionPooler: isPooler,
    note: isPooler
      ? "Using Supabase connection pooler (recommended)"
      : "Direct connection - consider using port 6543 pooler if issues occur",
    registrationCapacity: process.env.REGISTRATION_CAPACITY,
  };

  try {
    // Test database connection
    const result = await pool.query("SELECT NOW()");
    diagnostics.database = "CONNECTED";
    diagnostics.databaseTime = result.rows[0].now;

    // Check if teams table exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'teams'
      ) as teams_exists,
      EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'members'
      ) as members_exists,
      EXISTS (
        SELECT 1 FROM information_schema.tables 
        WHERE table_name = 'activity'
      ) as activity_exists
    `);
    diagnostics.tables = tableCheck.rows[0];

    // Check members table schema
    const membersSchema = await pool.query(`
      SELECT column_name, data_type, is_nullable 
      FROM information_schema.columns 
      WHERE table_name = 'members'
      ORDER BY ordinal_position
    `);
    diagnostics.membersColumns = membersSchema.rows.map((r) => `${r.column_name} (${r.data_type})`);

    // Count teams
    const teamCount = await pool.query(
      "SELECT COUNT(*) as count FROM teams WHERE deleted_at IS NULL",
    );
    diagnostics.teamCount = teamCount.rows[0].count;
  } catch (err) {
    diagnostics.database = "ERROR";
    diagnostics.databaseError = err.message;
    diagnostics.errorCode = err.code;
    diagnostics.stack = err.stack;
  }

  res.json(diagnostics);
});

// Routes (Phase 1-5)
app.use("/api/teams", teamsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/assignments", assignmentsRouter);
app.use("/api/allocations", assignmentsRouter); // Alias for frontend compatibility
app.use("/api/domains", domainsRouter);
app.use("/api/reporting", reportingRouter);
app.use("/api/settings", settingsRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Not found", path: req.path });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  logger.info("Server started", {
    port: PORT,
    environment: process.env.NODE_ENV || "development",
    frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  });
  console.log(`✅ Server running on http://localhost:${PORT}`);
  console.log(`📊 Admin dashboard: ${process.env.FRONTEND_URL || "http://localhost:5173"}/admin`);
  console.log(`🗄️  Database: ${(process.env.DATABASE_URL || "Not configured").split("@")[0]}@...`);
});

// Graceful shutdown
process.on("SIGINT", async () => {
  logger.info("Shutting down server");
  console.log("\n🛑 Shutting down gracefully...");
  await pool.end();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, shutting down");
  await pool.end();
  process.exit(0);
});
