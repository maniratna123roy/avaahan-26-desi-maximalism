import { logger } from '../utils/logger.js';

/**
 * Run migrations automatically on app startup
 * This is needed for Render free tier which doesn't support shell access
 */
export async function runStartupMigrations(pool) {
  const client = await pool.connect();
  
  try {
    logger.info('🚀 Running startup migrations...');

    // 1. Add PPT submission columns to teams table (if not exists)
    await client.query(`
      ALTER TABLE teams 
      ADD COLUMN IF NOT EXISTS ppt_link TEXT,
      ADD COLUMN IF NOT EXISTS ppt_submitted_at TIMESTAMP;
    `);
    logger.info('✅ PPT columns verified');

    // 1b. Add order column to domains table (if not exists)
    await client.query(`
      ALTER TABLE domains 
      ADD COLUMN IF NOT EXISTS "order" INT DEFAULT 1;
    `);
    logger.info('✅ Domains order column verified');

    // 2. Create settings table (if not exists)
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(255) UNIQUE NOT NULL,
        value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);
    `);
    logger.info('✅ Settings table verified');

    // 3. Insert default settings (ignore conflicts)
    await client.query(`
      INSERT INTO settings (key, value) 
      VALUES 
        ('ppt_submission_open', 'false'),
        ('registration_open', 'true'),
        ('results_revealed', 'false')
      ON CONFLICT (key) DO NOTHING;
    `);
    logger.info('✅ Default settings verified');

    // 4. Create registration ID sequence (if not exists)
    await client.query(`
      CREATE SEQUENCE IF NOT EXISTS team_registration_seq START 1;
    `);
    
    // Set sequence to current max + 1 if teams exist and sequence is lower
    const maxIdResult = await client.query(`
      SELECT COALESCE(MAX(CAST(SUBSTRING(registration_id FROM 10) AS INTEGER)), 0) as max_id
      FROM teams 
      WHERE registration_id LIKE 'AVH-IDEA-%'
    `);
    
    const currentMax = maxIdResult.rows[0].max_id;
    if (currentMax > 0) {
      const seqResult = await client.query(`SELECT last_value FROM team_registration_seq;`);
      const currentSeq = parseInt(seqResult.rows[0].last_value);
      
      if (currentMax >= currentSeq) {
        await client.query(`SELECT setval('team_registration_seq', $1, false);`, [currentMax + 1]);
        logger.info(`✅ Registration sequence updated to ${currentMax + 1}`);
      } else {
        logger.info(`✅ Registration sequence already at ${currentSeq}`);
      }
    } else {
      logger.info('✅ Registration sequence created');
    }

    // 5. Verify migrations ran successfully
    const settingsCount = await client.query('SELECT COUNT(*) FROM settings');
    logger.info(`✅ Startup migrations complete - ${settingsCount.rows[0].count} settings configured`);
    
    return true;
  } catch (err) {
    logger.error('❌ Startup migrations failed', { error: err.message, stack: err.stack });
    // Don't throw - let the app start anyway
    // Migrations might have already been run or there might be a transient error
    return false;
  } finally {
    client.release();
  }
}
