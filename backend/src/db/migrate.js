import { pool, testConnection } from './pool.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const schema = `
-- Drop existing tables (for fresh start)
DROP TABLE IF EXISTS activity CASCADE;
DROP TABLE IF EXISTS assignments CASCADE;
DROP TABLE IF EXISTS domains CASCADE;
DROP TABLE IF EXISTS members CASCADE;
DROP TABLE IF EXISTS teams CASCADE;

-- Teams Table
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registration_id VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(100) NOT NULL,
  leader_phone VARCHAR(20) NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Members Table
CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  branch VARCHAR(50) NOT NULL,
  is_leader BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Domains Table
CREATE TABLE domains (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  description TEXT,
  capacity INT DEFAULT 2,
  active BOOLEAN DEFAULT TRUE,
  display_order INT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Assignments (Lottery Results)
CREATE TABLE assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  domain_id UUID NOT NULL REFERENCES domains(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  confirmed_at TIMESTAMP,
  draw_id UUID,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Audit Log
CREATE TABLE activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action VARCHAR(50) NOT NULL,
  entity_type VARCHAR(50),
  entity_id UUID,
  details JSONB,
  ip_address INET,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_teams_registration_id ON teams(registration_id);
CREATE INDEX idx_members_team_id ON members(team_id);
CREATE INDEX idx_assignments_team_id ON assignments(team_id);
CREATE INDEX idx_assignments_domain_id ON assignments(domain_id);
CREATE INDEX idx_activity_created_at ON activity(created_at DESC);
`;

async function migrate() {
  const connected = await testConnection();
  if (!connected) {
    console.error('❌ Cannot migrate: database not connected');
    process.exit(1);
  }

  try {
    console.log('🔄 Running migrations...');
    await pool.query(schema);
    console.log('✅ Database schema created successfully');
    
    // Insert default domains
    await pool.query(`
      INSERT INTO domains (name, description, capacity, display_order, active)
      VALUES
        ('Domain 01', 'First domain allocation', 2, 1, true),
        ('Domain 02', 'Second domain allocation', 2, 2, true),
        ('Domain 03', 'Third domain allocation', 2, 3, true),
        ('Domain 04', 'Fourth domain allocation', 2, 4, true),
        ('Domain 05', 'Fifth domain allocation', 2, 5, true),
        ('Domain 06', 'Sixth domain allocation', 2, 6, true),
        ('Domain 07', 'Seventh domain allocation', 2, 7, true),
        ('Domain 08', 'Eighth domain allocation', 2, 8, true),
        ('Domain 09', 'Ninth domain allocation', 2, 9, true),
        ('Domain 10', 'Tenth domain allocation', 2, 10, true)
    `);
    console.log('✅ Default domains created');
    
    process.exit(0);
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  }
}

migrate();
