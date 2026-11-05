import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

export function createPool() {
  const { Pool } = pg;
  
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  pool.on('error', (err) => {
    console.error('🚨 Unexpected error on idle client', err);
    process.exit(-1);
  });

  return pool;
}

// Export a singleton pool instance
export const pool = createPool();

// Test connection
export async function testConnection() {
  try {
    const result = await pool.query('SELECT NOW()');
    console.log('✅ Database connected:', result.rows[0]);
    return true;
  } catch (err) {
    console.error('❌ Database connection failed:', err.message);
    return false;
  }
}
