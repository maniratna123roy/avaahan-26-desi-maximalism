import { logger } from '../utils/logger.js';

export async function health(req, res) {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query('SELECT NOW()');
    const isHealthy = result.rows.length > 0;

    logger.debug('Health check passed');

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      database: isHealthy ? 'connected' : 'disconnected',
      environment: process.env.NODE_ENV || 'development',
      version: '2.0.0',
    });
  } catch (err) {
    logger.error('Health check failed', { error: err.message });

    res.status(503).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      database: 'disconnected',
      error: err.message,
    });
  }
}
