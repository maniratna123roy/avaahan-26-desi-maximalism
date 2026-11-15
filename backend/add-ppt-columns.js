import { pool } from "./src/db/pool.js";
import { logger } from "./src/utils/logger.js";

async function addPptColumns() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    logger.info("Adding PPT submission columns to teams table");

    // Add PPT submission columns if they don't exist
    await client.query(`
      ALTER TABLE teams 
      ADD COLUMN IF NOT EXISTS ppt_link TEXT,
      ADD COLUMN IF NOT EXISTS ppt_submitted_at TIMESTAMP;
    `);

    await client.query("COMMIT");
    logger.info("PPT columns added successfully");

    // Verify
    const result = await client.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'teams' 
      AND column_name IN ('ppt_link', 'ppt_submitted_at')
    `);
    console.log("✅ PPT columns added:");
    console.table(result.rows);

    await pool.end();
    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    logger.error("Failed to add PPT columns", { error: err.message });
    console.error("❌ Error:", err);
    await pool.end();
    throw err;
  }
}

// Run migration
addPptColumns()
  .then(() => {
    console.log("✅ PPT columns migration successful");
    process.exit(0);
  })
  .catch((err) => {
    console.error("❌ Migration failed:", err.message);
    process.exit(1);
  });
