import { pool } from "./pool.js";
import { logger } from "../utils/logger.js";

export async function migrate() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    logger.info("Running database migrations");

    // Drop existing tables (development only)
    if (process.env.NODE_ENV === "development") {
      await client.query("DROP TABLE IF EXISTS activity CASCADE");
      await client.query("DROP TABLE IF EXISTS assignments CASCADE");
      await client.query("DROP TABLE IF EXISTS members CASCADE");
      await client.query("DROP TABLE IF EXISTS teams CASCADE");
      await client.query("DROP TABLE IF EXISTS domains CASCADE");
      await client.query("DROP TABLE IF EXISTS admins CASCADE");
    }

    // Create extensions
    await client.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');

    // Create tables

    // Admins table (Phase 3)
    await client.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        role VARCHAR(50) DEFAULT 'admin' CHECK (role IN ('admin', 'super-admin', 'organizer')),
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_login TIMESTAMP,
        deleted_at TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);
    `);

    // Teams table
    await client.query(`
      CREATE TABLE IF NOT EXISTS teams (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        registration_id VARCHAR(50) UNIQUE NOT NULL,
        name VARCHAR(255) NOT NULL,
        leader_phone VARCHAR(20) NOT NULL,
        ip_address VARCHAR(50),
        user_agent TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_teams_registration_id ON teams(registration_id);
      CREATE INDEX IF NOT EXISTS idx_teams_deleted_at ON teams(deleted_at);
    `);

    // Members table
    await client.query(`
      CREATE TABLE IF NOT EXISTS members (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL,
        academic_year VARCHAR(20) NOT NULL,
        branch VARCHAR(50) NOT NULL,
        is_leader BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        deleted_at TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_members_team_id ON members(team_id);
      CREATE INDEX IF NOT EXISTS idx_members_email ON members(email);
      CREATE INDEX IF NOT EXISTS idx_members_deleted_at ON members(deleted_at);
    `);

    // Domains table
    await client.query(`
      CREATE TABLE IF NOT EXISTS domains (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL UNIQUE,
        description TEXT,
        capacity INT DEFAULT 2,
        "order" INT DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Assignments table (Phase 4)
    await client.query(`
      CREATE TABLE IF NOT EXISTS assignments (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
        domain_id UUID NOT NULL REFERENCES domains(id),
        confirmed BOOLEAN DEFAULT FALSE,
        confirmation_token VARCHAR(255),
        confirmed_at TIMESTAMP,
        completed BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(team_id, domain_id)
      );
      CREATE INDEX IF NOT EXISTS idx_assignments_team_id ON assignments(team_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_domain_id ON assignments(domain_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_completed ON assignments(completed);
    `);

    // Activity log table
    await client.query(`
      CREATE TABLE IF NOT EXISTS activity (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        action VARCHAR(255) NOT NULL,
        entity_type VARCHAR(50) NOT NULL,
        entity_id VARCHAR(255) NOT NULL,
        details JSONB,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_activity_created_at ON activity(created_at);
      CREATE INDEX IF NOT EXISTS idx_activity_action ON activity(action);
      CREATE INDEX IF NOT EXISTS idx_activity_entity ON activity(entity_type, entity_id);
    `);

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
    logger.info("Database migrations completed successfully");

    // Seed default domains (Phase 1)
    const defaultDomains = [
      {
        name: "Inclusive Public Infrastructure & Universal Design",
        capacity: 2,
        description:
          "Public infrastructure is often designed without considering the needs of elderly people, persons with disabilities, children, and individuals with temporary mobility limitations. This creates opportunities to redesign public spaces and make them more accessible and inclusive.",
      },
      {
        name: "Civic Technology & E-Governance",
        capacity: 2,
        description:
          "Government services often involve complicated procedures, multiple departments, lengthy documentation, and limited transparency. This domain encourages to improve existing public-service delivery systems and make governance more accessible and efficient.",
      },
      {
        name: "Disaster Management & Emergency Response",
        capacity: 2,
        description:
          "Natural disasters and emergencies create challenges involving communication, evacuation, rescue coordination, and resource distribution. There is significant scope for developing solutions that improve emergency responses.",
      },
      {
        name: "Smart Agriculture & Precision Farming",
        capacity: 2,
        description:
          "Farmers often face difficulties related to crop diseases, unpredictable weather, irrigation, soil quality, and inefficient resource utilisation. This domain encourages the development of affordable technologies that improve agricultural productivity and reduce losses.",
      },
      {
        name: "Legal Technology & Access to Justice",
        capacity: 2,
        description:
          "Many people are unaware of their legal rights, the remedies available to them, or the correct legal procedures to follow when facing complex situations. Even when legal protections exist, people may struggle to access them because of complicated documentation, lack of legal awareness, language barriers, and the cost of professional assistance.",
      },
      {
        name: "Food Supply Chain Intelligence & Post-Harvest Loss Prevention",
        capacity: 2,
        description:
          "Preventing food spoilage between farms, storage facilities, transporters, retailers, and consumers.",
      },
      {
        name: "Skill Development & Workforce Readiness",
        capacity: 2,
        description:
          "There is often a mismatch between what students learn academically and what employers actually expect.",
      },
      {
        name: "Quantum Computing & Next-Generation Computational Solutions",
        capacity: 2,
        description:
          "Exploring advanced computational approaches to solve complex problems involving optimisation, simulation, cryptography, and scientific research.",
      },
      {
        name: "Augmented Reality, Virtual Reality & Immersive Experiences",
        capacity: 2,
        description:
          "Using immersive technologies to improve training, education, industrial operations, healthcare simulations, and spatial interaction.",
      },
      {
        name: "Cybersecurity, Digital Privacy & Cyber Resilience",
        capacity: 2,
        description:
          "Protecting individuals, organisations, and digital infrastructure against cyberattacks, online fraud, identity theft, data breaches, and unauthorised access. This domain encourages participants to develop solutions that improve digital security and privacy.",
      },
    ];

    for (let i = 0; i < defaultDomains.length; i++) {
      const domain = defaultDomains[i];
      await client.query(
        'INSERT INTO domains (name, description, capacity, "order") VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [domain.name, domain.description, domain.capacity, i + 1],
      );
    }

    logger.info("Default domains seeded", { count: defaultDomains.length });

    return true;
  } catch (err) {
    await client.query("ROLLBACK");
    logger.error("Migration failed", { error: err.message });
    throw err;
  } finally {
    client.release();
  }
}

// Run migration
if (process.argv[1].includes("migrate.js")) {
  migrate()
    .then(() => {
      console.log("✅ Database migration successful");
      process.exit(0);
    })
    .catch((err) => {
      console.error("❌ Migration failed:", err.message);
      process.exit(1);
    });
}
