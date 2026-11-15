import { pool } from "./src/db/pool.js";
import { logger } from "./src/utils/logger.js";

async function migrateProduction() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    console.log("🚀 Running production migrations...\n");

    // 1. Add PPT submission columns to teams table
    console.log("📝 Adding PPT submission columns to teams table...");
    await client.query(`
      ALTER TABLE teams 
      ADD COLUMN IF NOT EXISTS ppt_link TEXT,
      ADD COLUMN IF NOT EXISTS ppt_submitted_at TIMESTAMP;
    `);
    console.log("✅ PPT columns added\n");

    // 2. Create settings table
    console.log("📝 Creating settings table...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS settings (
        id SERIAL PRIMARY KEY,
        key VARCHAR(255) UNIQUE NOT NULL,
        value TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_settings_key ON settings(key);
    `);
    console.log("✅ Settings table created\n");

    // 3. Insert default settings
    console.log("📝 Inserting default settings...");
    await client.query(`
      INSERT INTO settings (key, value) 
      VALUES 
        ('ppt_submission_open', 'false'),
        ('registration_open', 'true')
      ON CONFLICT (key) DO NOTHING;
    `);
    console.log("✅ Default settings inserted\n");

    // 4. Create registration ID sequence if it doesn't exist
    console.log("📝 Creating registration ID sequence...");
    await client.query(`
      CREATE SEQUENCE IF NOT EXISTS team_registration_seq START 1;
    `);

    // Set sequence to current max + 1 if teams exist
    const maxIdResult = await client.query(`
      SELECT COALESCE(MAX(CAST(SUBSTRING(registration_id FROM 10) AS INTEGER)), 0) as max_id
      FROM teams 
      WHERE registration_id LIKE 'AVH-IDEA-%'
    `);

    if (maxIdResult.rows[0].max_id > 0) {
      await client.query(
        `
        SELECT setval('team_registration_seq', $1, false);
      `,
        [maxIdResult.rows[0].max_id + 1],
      );
      console.log(`✅ Sequence set to ${maxIdResult.rows[0].max_id + 1}\n`);
    } else {
      console.log("✅ Sequence created at 1\n");
    }

    await client.query("COMMIT");

    // Verify migrations
    console.log("🔍 Verifying migrations...\n");

    const teamColumns = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'teams' 
      AND column_name IN ('ppt_link', 'ppt_submitted_at')
    `);
    console.log("Teams table columns:");
    console.table(teamColumns.rows);

    const settings = await client.query("SELECT * FROM settings ORDER BY key");
    console.log("\nSettings:");
    console.table(settings.rows);

    const sequence = await client.query(`
      SELECT last_value FROM team_registration_seq;
    `);
    console.log("\nRegistration ID sequence:");
    console.table(sequence.rows);

    await pool.end();
    console.log("\n✅ All production migrations completed successfully!");
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    logger.error("Production migration failed", { error: err.message });
    console.error("\n❌ Migration failed:", err);
    await pool.end();
    throw err;
  }
}

// Run migration
migrateProduction()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ Fatal error:", err.message);
    process.exit(1);
  });
