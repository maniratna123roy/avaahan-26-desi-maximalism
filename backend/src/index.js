import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { createPool } from './db/pool.js';
import { health } from './routes/health.js';
import { teamsRouter } from './routes/teams.js';
import { adminRouter } from './routes/admin.js';
import { assignmentsRouter } from './routes/assignments.js';
import { domainsRouter } from './routes/domains.js';
import { reportingRouter } from './routes/reporting.js';
import { errorHandler } from './middleware/errorHandler.js';
import { logger } from './utils/logger.js';
import { createRateLimiter } from './middleware/rateLimiter.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize database pool
const pool = createPool();

// Store pool in app for use in routes
app.locals.pool = pool;

// Security middleware
app.use(helmet());

// CORS configuration - allow multiple origins
const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173').split(',').map(o => o.trim());
// Also allow common localhost/development origins
allowedOrigins.push('http://localhost:5173', 'http://localhost:3000', 'http://localhost:3001');
// Remove duplicates
const uniqueOrigins = [...new Set(allowedOrigins)];

app.use(cors({
  origin: uniqueOrigins,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// Rate limiting (Phase 3)
const generalLimiter = createRateLimiter(100, 60 * 1000);
app.use(generalLimiter);

// Request logging middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info('Request completed', {
      method: req.method,
      path: req.path,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      ip: req.ip,
    });
  });
  next();
});

// Health check
app.get('/api/health', health);

// Routes (Phase 1-5)
app.use('/api/teams', teamsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/assignments', assignmentsRouter);
app.use('/api/domains', domainsRouter);
app.use('/api/reporting', reportingRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
app.listen(PORT, () => {
  logger.info('Server started', {
    port: PORT,
    environment: process.env.NODE_ENV || 'development',
    frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  });
  console.log(`✅ Server running on http://localhost:${PORT}`);
  console.log(`📊 Admin dashboard: ${process.env.FRONTEND_URL || 'http://localhost:5173'}/admin`);
  console.log(`🗄️  Database: ${(process.env.DATABASE_URL || 'Not configured').split('@')[0]}@...`);
});

// Graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Shutting down server');
  console.log('\n🛑 Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down');
  await pool.end();
  process.exit(0);
});

