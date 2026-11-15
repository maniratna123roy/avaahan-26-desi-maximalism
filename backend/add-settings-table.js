import { pool } from "./src/db/pool.js";
import { logger } from "./src/utils/logger.js";

async function addSettingsTable() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    logger.info("Adding settings table if not exists");

    // Settings table for global application settings
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(255) UNIQUE NOT NULL,
        value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);
    `);

    // Insert default settings
    await client.query(`
      INSERT INTO settings (key, value) 
      VALUES 
        ('ppt_submission_open', 'false'),
        ('registration_open', 'true')
      ON CONFLICT (key) DO NOTHING;
    `);

    await client.query("COMMIT");
    logger.info("Settings table added successfully");

    // Verify
    const result = await client.query("SELECT * FROM settings");
    console.log("✅ Settings table created with default values:");
    console.table(result.rows);

    await pool.end();
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    logger.error("Failed to add settings table", { error: err.message });
    console.error("❌ Error:", err);
    await pool.end();
    throw err;
  }
}

// Run migration
addSettingsTable()
  .then(() => {
    console.log("✅ Settings table migration successful");
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ Migration failed:", err.message);
    process.exit(1);
  });
