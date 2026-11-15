import express from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { verifyAdminToken } from "../middleware/auth.js";
import { logActivity, logger } from "../utils/logger.js";
import { validateEmail, validatePhone, sanitizeTeamName } from "../utils/validators.js";

export const teamsRouter = express.Router();

// Phase 2: Enhanced Validation Schemas
const MemberSchema = z.object({
  name: z
    .string()
    .min(1, "Name required")
    .max(100)
    .transform((s) => s.trim()),
  email: z
    .string()
    .email("Invalid email")
    .toLowerCase()
    .transform((s) => s.trim()),
  academicYear: z
    .string()
    .min(1, "Academic year required")
    .transform((s) => s.trim()),
  branch: z
    .string()
    .min(1, "Branch required")
    .transform((s) => s.trim()),
});

const RegisterTeamSchema = z.object({
  teamName: z
    .string()
    .min(1, "Team name required")
    .max(100)
    .transform((s) => sanitizeTeamName(s)),
  leaderPhone: z.string().regex(/^\d{10}$/, "Phone must be 10 digits"),
  members: z.array(MemberSchema).min(2, "Minimum 2 members").max(3, "Maximum 3 members"),
});

const UpdateTeamSchema = z.object({
  teamName: z
    .string()
    .min(1)
    .max(100)
    .optional()
    .transform((s) => (s ? sanitizeTeamName(s) : undefined)),
  leaderPhone: z
    .string()
    .regex(/^\d{10}$/, "Phone must be 10 digits")
    .optional(),
  members: z.array(MemberSchema).min(2).max(3).optional(),
});

// POST /api/teams - Register a new team (Phase 2)
teamsRouter.post("/", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const startTime = Date.now();

  try {
    logger.debug("Team registration request received", { body: req.body });
    const input = RegisterTeamSchema.parse(req.body);
    logger.debug("Input validated", { teamName: input.teamName });

    // Check registration capacity
    const countResult = await pool.query("SELECT COUNT(*) FROM teams WHERE deleted_at IS NULL");
    const teamCount = parseInt(countResult.rows[0].count, 10);
    const capacity = parseInt(process.env.REGISTRATION_CAPACITY || "100", 10);
    logger.debug("Team count check", { teamCount, capacity });

    if (teamCount >= capacity) {
      logger.warn("Registration capacity reached", { currentCount: teamCount, capacity });
      return res
        .status(409)
        .json({ error: "Registration capacity reached", current: teamCount, capacity });
    }

    // Phase 2: Check for duplicate emails and phone
    const emailCheck = await pool.query(
      "SELECT COUNT(*) FROM members WHERE email = ANY($1::text[]) AND deleted_at IS NULL",
      [[...input.members.map((m) => m.email)]],
    );
    logger.debug("Email check done", { count: emailCheck.rows[0].count });

    if (parseInt(emailCheck.rows[0].count, 10) > 0) {
      logger.warn("Duplicate email attempt", { emails: input.members.map((m) => m.email) });
      return res.status(409).json({ error: "Email already registered" });
    }

    const phoneCheck = await pool.query(
      "SELECT COUNT(*) FROM teams WHERE leader_phone = $1 AND deleted_at IS NULL",
      [input.leaderPhone],
    );
    logger.debug("Phone check done", { count: phoneCheck.rows[0].count });

    if (parseInt(phoneCheck.rows[0].count, 10) > 0) {
      logger.warn("Duplicate phone attempt", { phone: input.leaderPhone });
      return res.status(409).json({ error: "Phone number already registered" });
    }

    // Start transaction
    logger.debug("Starting transaction");
    const client = await pool.connect();
    logger.debug("Client connected");

    try {
      await client.query("BEGIN");
      logger.debug("Transaction began");

      // Generate registration ID using database sequence to prevent race conditions
      // Create sequence if it doesn't exist
      await client.query(`
        CREATE SEQUENCE IF NOT EXISTS team_registration_seq START 1;
      `);

      // Get next sequence number atomically
      const seqResult = await client.query(`SELECT nextval('team_registration_seq') as seq`);
      const sequenceNum = parseInt(seqResult.rows[0].seq, 10);

      const registrationId = `${process.env.REGISTRATION_ID_PREFIX || "AVH-IDEA"}-${String(sequenceNum).padStart(4, "0")}`;
      logger.debug("Registration ID generated from sequence", { registrationId, sequenceNum });

      const teamResult = await client.query(
        "INSERT INTO teams (id, registration_id, name, leader_phone, ip_address, user_agent) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
        [
          uuidv4(),
          registrationId,
          input.teamName,
          input.leaderPhone,
          req.ip || "unknown",
          req.get("user-agent") || "unknown",
        ],
      );
      logger.debug("Team inserted");

      const team = teamResult.rows[0];

      // Create members
      for (let i = 0; i < input.members.length; i++) {
        const member = input.members[i];
        await client.query(
          "INSERT INTO members (id, team_id, name, email, academic_year, branch, is_leader) VALUES ($1, $2, $3, $4, $5, $6, $7)",
          [
            uuidv4(),
            team.id,
            member.name,
            member.email,
            member.academicYear,
            member.branch,
            i === 0,
          ],
        );
      }
      logger.debug("Members inserted", { count: input.members.length });

      // Log activity (non-critical, don't fail if it errors)
      try {
        await logActivity(client, "team_registered", "team", team.id, {
          teamName: input.teamName,
          memberCount: input.members.length,
          ip: req.ip || "unknown",
        });
        logger.debug("Activity logged");
      } catch (logErr) {
        logger.warn("Failed to log activity", { error: logErr.message });
        // Don't throw - activity logging is non-critical
      }

      await client.query("COMMIT");
      logger.debug("Transaction committed");

      logger.info("Team registered successfully", {
        teamId: team.id,
        registrationId: team.registration_id,
        duration: Date.now() - startTime,
      });

      res.status(201).json({
        teamId: team.id,
        registrationId: team.registration_id,
        message: "Team registered successfully",
      });
    } catch (err) {
      logger.error("Transaction error", { error: err.message, stack: err.stack });
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
      logger.debug("Client released");
    }
  } catch (err) {
    logger.error("Registration endpoint error", {
      error: err.message,
      stack: err.stack,
      type: err.constructor.name,
    });
    if (err instanceof z.ZodError) {
      logger.warn("Validation error in team registration", { errors: err.errors });
      return res.status(400).json({
        error: "Validation failed",
        details: err.errors.map((e) => ({
          path: Array.isArray(e.path) ? e.path.join(".") : e.path,
          message: e.message,
        })),
      });
    }
    // Return error to client with more details (log actual error)
    const errorMsg = err.message || "Unknown error";
    const errorCode = err.code || "NO_CODE";
    logger.error("Detailed error info", { errorMsg, errorCode, stack: err.stack });
    res.status(500).json({
      error: "Internal server error",
      message: errorMsg, // Always send the real message for debugging
      code: errorCode,
      type: err.constructor.name,
    });
  }
});

// GET /api/teams - List all teams (Phase 2: Pagination)
teamsRouter.get("/", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { page = 1, limit = 50, sort = "created_at", order = "DESC" } = req.query;

  try {
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (pageNum - 1) * limitNum;
    const validOrder = order.toUpperCase() === "ASC" ? "ASC" : "DESC";
    const validSort = ["created_at", "name", "registration_id"].includes(sort)
      ? sort
      : "created_at";

    const result = await pool.query(
      `
      SELECT 
        t.id,
        t.registration_id,
        t.name,
        t.leader_phone,
        t.created_at,
        t.ppt_link,
        t.ppt_submitted_at,
        t.is_finalist,
        t.selected_for_finale_at,
        a.domain_id as assigned_domain_id,
        d.name as assigned_domain_name,
        json_agg(json_build_object(
          'id', m.id,
          'name', m.name,
          'email', m.email,
          'academicYear', m.academic_year,
          'branch', m.branch,
          'isLeader', m.is_leader
        ) ORDER BY m.is_leader DESC) as members
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      LEFT JOIN assignments a ON t.id = a.team_id AND a.completed = true
      LEFT JOIN domains d ON a.domain_id = d.id
      WHERE t.deleted_at IS NULL
      GROUP BY t.id, a.domain_id, d.name
      ORDER BY t.${validSort} ${validOrder}
      LIMIT $1 OFFSET $2
    `,
      [limitNum, offset],
    );

    const countResult = await pool.query("SELECT COUNT(*) FROM teams WHERE deleted_at IS NULL");
    const totalCount = parseInt(countResult.rows[0].count, 10);

    res.json({
      teams: result.rows,
      pagination: {
        current: pageNum,
        limit: limitNum,
        total: totalCount,
        pages: Math.ceil(totalCount / limitNum),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/teams/:id - Get single team
teamsRouter.get("/:id", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT 
        t.id,
        t.registration_id,
        t.name,
        t.leader_phone,
        t.created_at,
        t.ppt_link,
        t.ppt_submitted_at,
        json_agg(json_build_object(
          'id', m.id,
          'name', m.name,
          'email', m.email,
          'academicYear', m.academic_year,
          'branch', m.branch,
          'isLeader', m.is_leader
        ) ORDER BY m.is_leader DESC) as members
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      WHERE t.id = $1 AND t.deleted_at IS NULL
      GROUP BY t.id
    `,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Team not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// PUT /api/teams/:id - Update team (Phase 2)
teamsRouter.put("/:id", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    logger.info("Team update request", { teamId: id, adminId: req.admin.id });
    const input = UpdateTeamSchema.parse(req.body);

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Get current team
      const teamResult = await client.query(
        "SELECT * FROM teams WHERE id = $1 AND deleted_at IS NULL",
        [id],
      );
      if (teamResult.rows.length === 0) {
        return res.status(404).json({ error: "Team not found" });
      }

      const team = teamResult.rows[0];
      let updated = false;

      // Update team name or phone
      if (input.teamName || input.leaderPhone) {
        const newName = input.teamName || team.name;
        const newPhone = input.leaderPhone || team.leader_phone;

        await client.query(
          "UPDATE teams SET name = $1, leader_phone = $2, updated_at = NOW() WHERE id = $3",
          [newName, newPhone, id],
        );
        updated = true;
      }

      // Update members if provided
      if (input.members) {
        await client.query("DELETE FROM members WHERE team_id = $1", [id]);

        for (let i = 0; i < input.members.length; i++) {
          const member = input.members[i];
          await client.query(
            "INSERT INTO members (id, team_id, name, email, academic_year, branch, is_leader) VALUES ($1, $2, $3, $4, $5, $6, $7)",
            [uuidv4(), id, member.name, member.email, member.academicYear, member.branch, i === 0],
          );
        }
        updated = true;
      }

      if (updated) {
        await logActivity(client, "team_updated", "team", id, {
          changes: { teamName: input.teamName, phone: input.leaderPhone },
          adminId: req.admin.id,
        });
      }

      await client.query("COMMIT");

      logger.info("Team updated successfully", { teamId: id });
      res.json({ message: "Team updated successfully" });
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ error: "Validation failed", details: err.errors });
    }
    next(err);
  }
});

// DELETE /api/teams/:id - Delete team
teamsRouter.delete("/:id", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    logger.info("Team deletion request", { teamId: id });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Get team to verify it exists
      const teamResult = await client.query(
        "SELECT * FROM teams WHERE id = $1 AND deleted_at IS NULL",
        [id],
      );
      if (teamResult.rows.length === 0) {
        return res.status(404).json({ error: "Team not found" });
      }

      const team = teamResult.rows[0];

      // Soft delete team and members
      await client.query("UPDATE teams SET deleted_at = NOW() WHERE id = $1", [id]);
      await client.query("UPDATE members SET deleted_at = NOW() WHERE team_id = $1", [id]);

      // Delete assignments if any
      await client.query("DELETE FROM assignments WHERE team_id = $1", [id]);

      await client.query("COMMIT");

      logger.info("Team deleted successfully", { teamId: id });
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

// POST /api/teams/reset - Reset/clear registrations or full database
teamsRouter.post("/reset", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { kind = "registrations" } = req.body || {};

  try {
    logger.info("Database reset requested", { kind });
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      if (kind === "registrations" || kind === "full") {
        // Clear all assignments, members, and teams
        await client.query("DELETE FROM assignments");
        await client.query("DELETE FROM members");
        await client.query("DELETE FROM teams");
      }

      if (kind === "allocations") {
        await client.query("DELETE FROM assignments");
      }

      await client.query("COMMIT");
      logger.info("Database reset successful", { kind });
      res.json({ message: `Successfully reset ${kind}` });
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

// GET /api/teams/count/all - Get team count
teamsRouter.get("/count/all", async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query("SELECT COUNT(*) FROM teams WHERE deleted_at IS NULL");
    const count = parseInt(result.rows[0].count, 10);
    const capacity = parseInt(process.env.REGISTRATION_CAPACITY || "100", 10);

    res.json({
      registered: count,
      capacity,
      available: Math.max(0, capacity - count),
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/teams/ppt - Submit or update PPT link
teamsRouter.post("/ppt", async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const { registrationId, email, pptLink } = req.body;

    // Validate required fields
    if (!registrationId || !email || !pptLink) {
      return res.status(400).json({
        error: "Missing required fields. Please provide registrationId, email, and pptLink.",
      });
    }

    // Validate URL format
    try {
      new URL(pptLink);
    } catch {
      return res.status(400).json({ error: "Invalid PPT link URL format" });
    }

    logger.info("PPT submission request", { registrationId, email });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Find team by registration ID
      const teamResult = await client.query(
        "SELECT id, registration_id FROM teams WHERE registration_id = $1 AND deleted_at IS NULL",
        [registrationId.toUpperCase()],
      );

      if (teamResult.rows.length === 0) {
        return res.status(404).json({
          error: "Team not found. Please check your registration ID.",
        });
      }

      const team = teamResult.rows[0];

      // Verify email matches a team member (leader)
      const memberCheck = await client.query(
        "SELECT id FROM members WHERE team_id = $1 AND email = $2 AND is_leader = true AND deleted_at IS NULL",
        [team.id, email.toLowerCase()],
      );

      if (memberCheck.rows.length === 0) {
        return res.status(403).json({
          error:
            "Email does not match team leader. Please use the leader email provided during registration.",
        });
      }

      // Update team with PPT link (store in a new column or use metadata)
      // For now, we'll add a ppt_link column - you may need to run migration
      await client.query(`
        ALTER TABLE teams ADD COLUMN IF NOT EXISTS ppt_link TEXT;
        ALTER TABLE teams ADD COLUMN IF NOT EXISTS ppt_submitted_at TIMESTAMP;
      `);

      await client.query(
        "UPDATE teams SET ppt_link = $1, ppt_submitted_at = NOW(), updated_at = NOW() WHERE id = $2",
        [pptLink, team.id],
      );

      await logActivity(client, "ppt_submitted", "team", team.id, {
        registrationId: team.registration_id,
        pptLink,
        submittedBy: email,
      });

      await client.query("COMMIT");

      logger.info("PPT link updated successfully", {
        teamId: team.id,
        registrationId: team.registration_id,
      });

      res.json({
        success: true,
        message: "PPT link submitted successfully",
        registrationId: team.registration_id,
        submittedAt: new Date().toISOString(),
      });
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

// PUT /api/teams/:id/ppt - Update or delete PPT link (admin only)
teamsRouter.put("/:id/ppt", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;
  const { pptLink } = req.body;

  try {
    logger.info("Admin PPT update request", {
      teamId: id,
      pptLink: pptLink ? "updating" : "deleting",
    });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Find team
      const teamResult = await client.query(
        "SELECT id, registration_id, name FROM teams WHERE id = $1 AND deleted_at IS NULL",
        [id],
      );

      if (teamResult.rows.length === 0) {
        return res.status(404).json({ error: "Team not found" });
      }

      const team = teamResult.rows[0];

      // Update PPT link (can be empty string to delete)
      const pptValue = pptLink ? pptLink.trim() : null;
      const timestampValue = pptValue ? "NOW()" : "NULL";

      await client.query(
        `UPDATE teams SET ppt_link = $1, ppt_submitted_at = ${timestampValue}, updated_at = NOW() WHERE id = $2`,
        [pptValue, team.id],
      );

      await logActivity(client, pptValue ? "ppt_updated" : "ppt_deleted", "team", team.id, {
        registrationId: team.registration_id,
        pptLink: pptValue,
      });

      await client.query("COMMIT");

      logger.info("PPT link updated by admin", {
        teamId: team.id,
        action: pptValue ? "updated" : "deleted",
      });

      res.json({
        success: true,
        message: pptValue ? "PPT link updated successfully" : "PPT link removed successfully",
        teamId: team.id,
      });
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

// PUT /api/teams/:id/finalist - Toggle finalist status
teamsRouter.put("/:id/finalist", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;
  const { isFinalist } = req.body;

  try {
    // Look up team by DB ID first, then by registration_id as fallback
    let teamResult = await pool.query(
      "SELECT id, registration_id, name FROM teams WHERE id = $1 AND deleted_at IS NULL",
      [id],
    );

    if (teamResult.rows.length === 0) {
      // Try by registration_id
      teamResult = await pool.query(
        "SELECT id, registration_id, name FROM teams WHERE registration_id = $1 AND deleted_at IS NULL",
        [id],
      );
    }

    if (teamResult.rows.length === 0) {
      return res.status(404).json({ error: "Team not found" });
    }

    const team = teamResult.rows[0];

    await pool.query(
      `UPDATE teams SET 
        is_finalist = $1, 
        selected_for_finale_at = $2,
        updated_at = NOW()
       WHERE id = $3`,
      [isFinalist, isFinalist ? new Date().toISOString() : null, team.id],
    );

    logger.info("Finalist status updated", { teamId: team.id, isFinalist });

    res.json({
      success: true,
      teamId: team.id,
      registrationId: team.registration_id,
      isFinalist,
    });
  } catch (err) {
    next(err);
  }
});
