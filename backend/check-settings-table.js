import { pool } from './src/db/pool.js';

async function checkSettingsTable() {
  try {
    console.log('🔍 Checking settings table...');
    
    // Check if table exists
    const tableCheck = await pool.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name = 'settings'
      );
    `);
    
    console.log('Settings table exists:', tableCheck.rows[0].exists);
    
    if (tableCheck.rows[0].exists) {
      // Get all settings
      const settings = await pool.query('SELECT * FROM settings');
      console.log('Current settings:', settings.rows);
    }
    
    await pool.end();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err.message);
    process.exit(1);
  }
}

checkSettingsTable();
