import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

export function createPool() {
  const { Pool } = pg;

  let connectionString = process.env.DATABASE_URL;

  // Supabase connection pooler uses port 6543 instead of 5432
  // This can help with connection issues on platforms like Render
  // If DATABASE_URL uses :5432, suggest trying the pooler port
  if (connectionString && connectionString.includes(":5432")) {
    console.log(
      "💡 NOTE: Using direct connection port 5432. If connection fails, try Supabase connection pooler on port 6543",
    );
    console.log("   Set DATABASE_URL to use :6543 and add ?pgbouncer=true");
  }

  // Parse the connection string and add options
  let poolConfig = {
    connectionString,
    // Set connection timeout
    connectionTimeoutMillis: 15000,
    // Set query timeout
    query_timeout: 30000,
    // Set idle timeout
    idleTimeoutMillis: 30000,
    // Set max pool size smaller for Render
    max: 5,
    // Allow self-signed SSL certificates for Supabase cloud PostgreSQL
    ssl: {
      rejectUnauthorized: false,
    },
    // Force IPv4 by setting the host family
    // This helps when DNS returns IPv6 but the platform doesn't support it
    options: "-c search_path=public",
  };

  const pool = new Pool(poolConfig);

  pool.on("error", (err) => {
    console.error("🚨 Unexpected error on idle client", err);
    process.exit(-1);
  });

  return pool;
}

// Export a singleton pool instance
export const pool = createPool();

// Test connection
export async function testConnection() {
  try {
    const result = await pool.query("SELECT NOW()");
    console.log("✅ Database connected:", result.rows[0]);
    return true;
  } catch (err) {
    console.error("❌ Database connection failed:", err.message);
    return false;
  }
}
