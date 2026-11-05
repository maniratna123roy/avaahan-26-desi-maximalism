import { logger } from '../utils/logger.js';

export class AppError extends Error {
  constructor(message, statusCode = 500, details = {}) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
    this.timestamp = new Date().toISOString();
  }
}

export function errorHandler(err, req, res, next) {
  logger.error('Error caught', {
    message: err.message,
    statusCode: err.statusCode || 500,
    path: req.path,
    method: req.method,
    stack: err.stack,
  });

  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: err.message,
      statusCode: err.statusCode,
      details: err.details,
      timestamp: err.timestamp,
    });
  }

  // Handle PostgreSQL errors
  if (err.code === '23505') {
    return res.status(409).json({
      error: 'Unique constraint violation',
      statusCode: 409,
      message: 'This record already exists',
    });
  }

  if (err.code === '23503') {
    return res.status(400).json({
      error: 'Foreign key constraint violation',
      statusCode: 400,
      message: 'Referenced record does not exist',
    });
  }

  if (err.code === 'ECONNREFUSED') {
    return res.status(503).json({
      error: 'Database connection failed',
      statusCode: 503,
      message: 'Service temporarily unavailable',
    });
  }

  // Default error response
  res.status(err.statusCode || 500).json({
    error: process.env.NODE_ENV === 'production' 
      ? 'Internal server error' 
      : err.message,
    statusCode: err.statusCode || 500,
    timestamp: new Date().toISOString(),
  });
}
