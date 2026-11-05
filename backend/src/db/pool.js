import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

export function createPool() {
  const { Pool } = pg;
  
  const connectionString = process.env.DATABASE_URL;
  
  // Parse the connection string and add options to prefer IPv4
  let poolConfig = {
    connectionString,
    // Set connection timeout
    connectionTimeoutMillis: 10000,
    // Set query timeout
    query_timeout: 30000,
    // Set idle timeout
    idleTimeoutMillis: 30000,
    // Set max pool size smaller for Render
    max: 5,
  };
  
  // Try to force IPv4 if using IPv6 causes issues
  if (connectionString && !connectionString.includes('sslmode')) {
    poolConfig.connectionString = connectionString + (connectionString.includes('?') ? '&' : '?') + 'sslmode=require';
  }
  
  const pool = new Pool(poolConfig);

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
