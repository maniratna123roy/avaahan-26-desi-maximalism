import express from 'express';
import { logger } from '../utils/logger.js';

export const settingsRouter = express.Router();

// GET /api/settings - Get all public settings
settingsRouter.get('/', async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query('SELECT key, value FROM settings');
    
    const settings = {};
    result.rows.forEach(row => {
      // Convert string values to appropriate types
      if (row.value === 'true') settings[row.key] = true;
      else if (row.value === 'false') settings[row.key] = false;
      else settings[row.key] = row.value;
    });
    
    res.json(settings);
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/:key - Update a setting
settingsRouter.put('/:key', async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { key } = req.params;
  const { value } = req.body;
  
  try {
    // Validate request body
    if (value === undefined || value === null) {
      logger.warn('Setting update missing value', { key, body: req.body });
      return res.status(400).json({ error: 'Missing required field: value' });
    }
    
    logger.info('Setting update request', { key, value });
    
    // Validate allowed settings
    const allowedSettings = ['ppt_submission_open', 'registration_open', 'results_revealed'];
    if (!allowedSettings.includes(key)) {
      return res.status(400).json({ error: 'Invalid setting key' });
    }
    
    // Convert value to string for storage
    const valueStr = typeof value === 'boolean' ? String(value) : String(value);
    
    const result = await pool.query(
      'UPDATE settings SET value = $1, updated_at = NOW() WHERE key = $2 RETURNING *',
      [valueStr, key]
    );
    
    if (result.rows.length === 0) {
      // Insert if doesn't exist
      await pool.query(
        'INSERT INTO settings (key, value) VALUES ($1, $2)',
        [key, valueStr]
      );
    }
    
    logger.info('Setting updated', { key, value: valueStr });
    
    res.json({
      success: true,
      key,
      value: value,
      message: `Setting '${key}' updated successfully`,
    });
  } catch (err) {
    next(err);
  }
});
