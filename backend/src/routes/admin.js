import express from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import {
  verifyAdminToken,
  generateAdminToken,
  hashPassword,
  comparePassword,
  verifyRefreshToken,
  generateRefreshToken,
  verifyAdminRole,
} from "../middleware/auth.js";
import {
  createRateLimiter,
  createLoginRateLimiter,
  recordFailedLoginAttempt,
  clearLoginAttempts,
} from "../middleware/rateLimiter.js";
import { logger, logActivity } from "../utils/logger.js";

export const adminRouter = express.Router();

// Rate limiters
const generalLimiter = createRateLimiter(100, 60 * 1000); // 100 requests per minute
const loginLimiter = createLoginRateLimiter(5, 15 * 60 * 1000); // 5 attempts per 15 minutes

adminRouter.use(generalLimiter);

// Phase 3: Admin login with multi-admin support
adminRouter.post("/login", loginLimiter, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const { adminId, password } = req.body;

    if (!adminId || !password) {
      recordFailedLoginAttempt(req);
      return res.status(400).json({ error: "Missing adminId or password" });
    }

    // For backwards compatibility, support password-only login
    let admin = null;
    if (adminId === "default") {
      const defaultPassword = process.env.ADMIN_PASSWORD || "comeletsrise";
      if (password === defaultPassword) {
        admin = {
          id: "admin_default",
          name: "Admin",
          role: "admin",
          email: "admin@ideathon.local",
        };
      }
    } else {
      // Query database for admin with hashed password
      const result = await pool.query(
        "SELECT id, name, email, role, password_hash FROM admins WHERE id = $1 OR email = $1",
        [adminId],
      );

      if (result.rows.length === 0) {
        recordFailedLoginAttempt(req);
        logger.warn("Login attempt with unknown admin", { adminId });
        return res.status(401).json({ error: "Invalid credentials" });
      }

      const adminRecord = result.rows[0];
      const passwordMatch = await comparePassword(password, adminRecord.password_hash);

      if (!passwordMatch) {
        recordFailedLoginAttempt(req);
        logger.warn("Failed login attempt", { adminId: adminRecord.id });
        return res.status(401).json({ error: "Invalid credentials" });
      }

      admin = {
        id: adminRecord.id,
        name: adminRecord.name,
        role: adminRecord.role,
        email: adminRecord.email,
      };
    }

    clearLoginAttempts(req);

    const token = generateAdminToken(admin);
    const refreshToken = generateRefreshToken(admin);

    // Log login activity
    const client = await pool.connect();
    try {
      await logActivity(client, "admin_login", "admin", admin.id, {
        ip: req.ip,
        userAgent: req.get("user-agent"),
      });
    } finally {
      client.release();
    }

    logger.info("Admin login successful", { adminId: admin.id });

    res.json({
      token,
      refreshToken,
      admin,
      expiresIn: 86400, // 24 hours
    });
  } catch (err) {
    next(err);
  }
});

// Phase 3: Refresh token endpoint
adminRouter.post("/refresh", async (req, res, next) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({ error: "No refresh token provided" });
    }

    const decoded = verifyRefreshToken(refreshToken);
    if (!decoded) {
      return res.status(401).json({ error: "Invalid refresh token" });
    }

    const newToken = generateAdminToken({
      id: decoded.id,
      name: decoded.name,
      role: decoded.role,
      email: decoded.email,
    });

    logger.info("Token refreshed", { adminId: decoded.id });

    res.json({
      token: newToken,
      expiresIn: 86400,
    });
  } catch (err) {
    next(err);
  }
});

// Phase 3: Create new admin (super-admin only)
adminRouter.post(
  "/create",
  verifyAdminToken,
  verifyAdminRole(["super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;

    try {
      const { name, email, role, password } = req.body;

      if (!name || !email || !role || !password) {
        return res.status(400).json({ error: "Missing required fields" });
      }

      if (!["admin", "super-admin", "organizer"].includes(role)) {
        return res.status(400).json({ error: "Invalid role" });
      }

      // Check if email already exists
      const exists = await pool.query("SELECT id FROM admins WHERE email = $1", [email]);
      if (exists.rows.length > 0) {
        return res.status(409).json({ error: "Email already in use" });
      }

      const adminId = uuidv4();
      const passwordHash = await hashPassword(password);

      const result = await pool.query(
        "INSERT INTO admins (id, name, email, role, password_hash) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, email, role",
        [adminId, name, email, role, passwordHash],
      );

      const client = await pool.connect();
      try {
        await logActivity(client, "admin_created", "admin", adminId, {
          name,
          email,
          role,
          createdBy: req.admin.id,
        });
      } finally {
        client.release();
      }

      logger.info("New admin created", { adminId, email, role });

      res.status(201).json(result.rows[0]);
    } catch (err) {
      next(err);
    }
  },
);

// Phase 3: List all admins (super-admin only)
adminRouter.get(
  "/admins",
  verifyAdminToken,
  verifyAdminRole(["super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;

    try {
      const result = await pool.query(
        "SELECT id, name, email, role, created_at, last_login FROM admins ORDER BY created_at DESC",
      );

      res.json({
        admins: result.rows,
        count: result.rows.length,
      });
    } catch (err) {
      next(err);
    }
  },
);

// Phase 3: Update admin password
adminRouter.post("/change-password", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: "Missing passwords" });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    // Get current admin's password hash
    const adminRecord = await pool.query("SELECT password_hash FROM admins WHERE id = $1", [
      req.admin.id,
    ]);

    if (adminRecord.rows.length === 0) {
      return res.status(404).json({ error: "Admin not found" });
    }

    const passwordMatch = await comparePassword(currentPassword, adminRecord.rows[0].password_hash);
    if (!passwordMatch) {
      logger.warn("Failed password change attempt", { adminId: req.admin.id });
      return res.status(401).json({ error: "Current password is incorrect" });
    }

    const newPasswordHash = await hashPassword(newPassword);
    await pool.query("UPDATE admins SET password_hash = $1 WHERE id = $2", [
      newPasswordHash,
      req.admin.id,
    ]);

    logger.info("Admin password changed", { adminId: req.admin.id });

    res.json({ message: "Password changed successfully" });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/stats - Statistics
adminRouter.get("/stats", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const teamsCount = await pool.query("SELECT COUNT(*) FROM teams WHERE deleted_at IS NULL");
    const membersCount = await pool.query("SELECT COUNT(*) FROM members WHERE deleted_at IS NULL");
    const assignmentsCount = await pool.query(
      "SELECT COUNT(*) FROM assignments WHERE completed = true",
    );

    const branchStats = await pool.query(`
      SELECT branch, COUNT(*) as count FROM members 
      WHERE deleted_at IS NULL
      GROUP BY branch ORDER BY count DESC
    `);

    const yearStats = await pool.query(`
      SELECT academic_year, COUNT(*) as count FROM members 
      WHERE deleted_at IS NULL
      GROUP BY academic_year
    `);

    const domainStats = await pool.query(`
      SELECT d.id, d.name, COUNT(a.id) as team_count
      FROM domains d
      LEFT JOIN assignments a ON d.id = a.domain_id
      GROUP BY d.id
      ORDER BY team_count DESC
    `);

    res.json({
      teams: parseInt(teamsCount.rows[0].count),
      members: parseInt(membersCount.rows[0].count),
      assignments: parseInt(assignmentsCount.rows[0].count),
      branches: branchStats.rows,
      academicYears: yearStats.rows,
      domains: domainStats.rows,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/teams - All teams with assignments
adminRouter.get("/teams", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query(`
      SELECT 
        t.id,
        t.registration_id,
        t.name,
        t.leader_phone,
        t.created_at,
        json_agg(json_build_object(
          'id', m.id,
          'name', m.name,
          'email', m.email,
          'academicYear', m.academic_year,
          'branch', m.branch,
          'isLeader', m.is_leader
        ) ORDER BY m.is_leader DESC) as members,
        a.id as assignment_id,
        d.name as domain_name,
        a.confirmed,
        a.created_at as assigned_at
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      LEFT JOIN assignments a ON t.id = a.team_id
      LEFT JOIN domains d ON a.domain_id = d.id
      WHERE t.deleted_at IS NULL
      GROUP BY t.id, a.id, d.id
      ORDER BY t.created_at DESC
    `);

    res.json({
      teams: result.rows,
      count: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/export/csv - Export as CSV
adminRouter.get("/export/csv", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query(`
      SELECT 
        t.registration_id,
        t.name as team_name,
        t.leader_phone,
        m.name as member_name,
        m.email,
        m.academic_year,
        m.branch,
        d.name as domain_name,
        a.confirmed as assignment_confirmed,
        t.created_at
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      LEFT JOIN assignments a ON t.id = a.team_id
      LEFT JOIN domains d ON a.domain_id = d.id
      WHERE t.deleted_at IS NULL
      ORDER BY t.registration_id, m.is_leader DESC
    `);

    // Simple CSV generation with header
    const keys = result.rows.length > 0 ? Object.keys(result.rows[0]) : [];
    const csvRows = [keys.map((k) => `"${k}"`).join(",")];
    result.rows.forEach((row) => {
      const values = keys.map((key) => {
        const val = row[key];
        if (val === null || val === undefined) return '""';
        if (typeof val === "boolean") return val ? '"Yes"' : '"No"';
        if (val instanceof Date) return `"${val.toISOString()}"`;
        return `"${String(val).replace(/"/g, '""')}"`;
      });
      csvRows.push(values.join(","));
    });
    const csv = csvRows.join("\n");
    res.set("Content-Type", "text/csv");
    res.set("Content-Disposition", "attachment; filename=ideathon-teams.csv");
    res.send(csv);

    logger.info("CSV export generated", { adminId: req.admin.id, rows: result.rows.length });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/activity - Audit log
adminRouter.get(
  "/activity",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;
    const { limit = 100, offset = 0 } = req.query;

    try {
      const result = await pool.query(
        "SELECT * FROM activity ORDER BY created_at DESC LIMIT $1 OFFSET $2",
        [Math.min(limit, 500), offset],
      );

      const countResult = await pool.query("SELECT COUNT(*) FROM activity");

      res.json({
        activities: result.rows,
        total: parseInt(countResult.rows[0].count),
        limit,
        offset,
      });
    } catch (err) {
      next(err);
    }
  },
);

// DELETE /api/admin/teams/:id - Delete team
adminRouter.delete("/teams/:id", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    logger.info("Delete team request", { teamId: id, adminId: req.admin.id });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const teamResult = await client.query(
        "SELECT * FROM teams WHERE id = $1 AND deleted_at IS NULL",
        [id],
      );
      if (teamResult.rows.length === 0) {
        return res.status(404).json({ error: "Team not found" });
      }

      await client.query("UPDATE teams SET deleted_at = NOW() WHERE id = $1", [id]);
      await client.query("UPDATE members SET deleted_at = NOW() WHERE team_id = $1", [id]);
      await client.query("DELETE FROM assignments WHERE team_id = $1", [id]);

      await logActivity(client, "team_deleted", "team", id, { adminId: req.admin.id });
      await client.query("COMMIT");

      logger.info("Team deleted", { teamId: id });
      res.json({ message: "Team deleted successfully" });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});
