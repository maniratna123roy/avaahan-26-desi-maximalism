import express from "express";
import { v4 as uuidv4 } from "uuid";
import { verifyAdminToken, verifyAdminRole } from "../middleware/auth.js";
import { logger, logActivity } from "../utils/logger.js";

export const assignmentsRouter = express.Router();

// POST /api/allocations/sync - Sync allocations from frontend to database
// This endpoint receives confirmed allocations from the frontend lottery system
// and ensures they are saved to the database
assignmentsRouter.post("/sync", async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const { allocations } = req.body;

    if (!Array.isArray(allocations)) {
      return res.status(400).json({ error: "allocations must be an array" });
    }

    logger.info("Syncing allocations from frontend", { count: allocations.length });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // IMPORTANT: Do NOT delete all assignments! Use UPSERT pattern instead.
      // This preserves existing assignments and only updates/adds new ones.

      let insertCount = 0;
      let updateCount = 0;

      for (const alloc of allocations) {
        const { teamId, domainId, domainLabel, confirmedAt, teamRegistrationId } = alloc;

        // Look up team by ID first
        let teamCheck = await client.query(
          "SELECT id FROM teams WHERE id = $1 AND deleted_at IS NULL",
          [teamId],
        );
        let dbTeamId = teamId;

        // If not found by ID, try by registration_id (frontend IDs differ from database IDs)
        if (teamCheck.rows.length === 0 && teamRegistrationId) {
          logger.info("Team not found by ID, trying registration_id", {
            teamId,
            teamRegistrationId,
          });
          const regCheck = await client.query(
            "SELECT id FROM teams WHERE registration_id = $1 AND deleted_at IS NULL",
            [teamRegistrationId],
          );
          if (regCheck.rows.length > 0) {
            dbTeamId = regCheck.rows[0].id;
            logger.info("Found team by registration_id", {
              frontendId: teamId,
              dbId: dbTeamId,
              regId: teamRegistrationId,
            });
          }
        }

        // If still not found, skip this assignment
        if (teamCheck.rows.length === 0 && dbTeamId === teamId) {
          logger.warn("Team not found during sync (tried both ID and registration_id), skipping", {
            teamId,
            teamRegistrationId,
          });
          continue;
        }

        // Verify domain exists (or create it if it doesn't)
        let domainResult = await client.query("SELECT id FROM domains WHERE id = $1", [domainId]);
        if (domainResult.rows.length === 0) {
          // Create domain if it doesn't exist
          await client.query(
            "INSERT INTO domains (id, name, capacity) VALUES ($1, $2, 999) ON CONFLICT (id) DO NOTHING",
            [domainId, domainLabel || "Unknown Domain"],
          );
          logger.info("Created missing domain during sync", { domainId, name: domainLabel });
        }

        // First, remove any OTHER domain assignments for this team (team can only be in ONE domain)
        const deleteOthers = await client.query(
          "DELETE FROM assignments WHERE team_id = $1 AND domain_id != $2",
          [dbTeamId, domainId],
        );

        if (deleteOthers.rowCount > 0) {
          logger.info("Removed conflicting assignments for team", {
            teamId: dbTeamId,
            removed: deleteOthers.rowCount,
          });
        }

        // Then upsert the new/updated assignment
        const upsertResult = await client.query(
          `INSERT INTO assignments (id, team_id, domain_id, confirmed, confirmed_at, completed) 
           VALUES ($1, $2, $3, true, $4, true)
           ON CONFLICT (team_id, domain_id) DO UPDATE
           SET confirmed = true, confirmed_at = EXCLUDED.confirmed_at, completed = true
           RETURNING (xmax = 0) AS inserted`,
          [uuidv4(), dbTeamId, domainId, confirmedAt || new Date().toISOString()],
        );

        if (upsertResult.rows[0].inserted) {
          insertCount++;
        } else {
          updateCount++;
        }
      }

      await logActivity(client, "allocations_synced", "lottery", "sync_" + Date.now(), {
        total: allocations.length,
        inserted: insertCount,
        updated: updateCount,
        source: "frontend",
      });

      await client.query("COMMIT");

      logger.info("Allocations synced successfully", {
        total: allocations.length,
        inserted: insertCount,
        updated: updateCount,
      });

      res.json({
        message: "Allocations synced successfully",
        total: allocations.length,
        inserted: insertCount,
        updated: updateCount,
        timestamp: new Date().toISOString(),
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

// Phase 4: Draw lottery with duplicate prevention
assignmentsRouter.post(
  "/draw",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;

    try {
      logger.info("Lottery draw initiated", { adminId: req.admin.id });

      // Check if draw already completed
      const checkDraw = await pool.query("SELECT COUNT(*) FROM assignments WHERE completed = true");
      const completedCount = parseInt(checkDraw.rows[0].count, 10);

      if (completedCount > 0) {
        logger.warn("Lottery already drawn", { adminId: req.admin.id });
        return res.status(409).json({
          error: "Lottery already drawn. Clear assignments to redraw.",
          completedCount,
        });
      }

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        // Get all teams
        const teamsResult = await client.query(
          "SELECT id FROM teams WHERE deleted_at IS NULL ORDER BY RANDOM()",
        );
        const teams = teamsResult.rows.map((r) => r.id);

        // Get all domains
        const domainsResult = await client.query("SELECT id, capacity FROM domains ORDER BY id");
        const domains = domainsResult.rows;

        if (teams.length === 0) {
          return res.status(400).json({ error: "No teams registered" });
        }

        if (domains.length === 0) {
          return res.status(400).json({ error: "No domains configured" });
        }

        // Phase 4: Refined allocation algorithm with capacity constraints
        const assignments = [];
        const domainTeamCounts = {};
        domains.forEach((d) => {
          domainTeamCounts[d.id] = { current: 0, capacity: d.capacity };
        });

        // Allocate teams to domains respecting capacity
        for (const teamId of teams) {
          let assigned = false;

          // Try to assign to domain with lowest count
          const availableDomains = domains
            .filter((d) => domainTeamCounts[d.id].current < d.capacity)
            .sort((a, b) => domainTeamCounts[a.id].current - domainTeamCounts[b.id].current);

          if (availableDomains.length === 0) {
            logger.warn("No available domain capacity for team", { teamId });
            continue;
          }

          const selectedDomain = availableDomains[0];
          assignments.push({
            id: uuidv4(),
            teamId,
            domainId: selectedDomain.id,
          });

          domainTeamCounts[selectedDomain.id].current += 1;
          assigned = true;

          if (!assigned) {
            logger.warn("Team allocation failed", { teamId });
          }
        }

        // Insert assignments atomically
        for (const assignment of assignments) {
          await client.query(
            "INSERT INTO assignments (id, team_id, domain_id, completed) VALUES ($1, $2, $3, true)",
            [assignment.id, assignment.teamId, assignment.domainId],
          );
        }

        // Log draw completion
        await logActivity(client, "lottery_drawn", "lottery", "draw_" + Date.now(), {
          teamsAssigned: assignments.length,
          domainsCount: domains.length,
          adminId: req.admin.id,
        });

        await client.query("COMMIT");

        logger.info("Lottery draw completed", {
          adminId: req.admin.id,
          assignmentsCount: assignments.length,
          teamsCount: teams.length,
        });

        res.status(201).json({
          message: "Lottery draw completed",
          assigned: assignments.length,
          total: teams.length,
          timestamp: new Date().toISOString(),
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
  },
);

// GET /api/assignments - List all assignments
assignmentsRouter.get("/", async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query(`
      SELECT 
        a.id,
        a.team_id,
        t.registration_id,
        t.name as team_name,
        a.domain_id,
        d.name as domain_name,
        a.confirmed,
        a.confirmation_token,
        a.confirmed_at,
        a.created_at
      FROM assignments a
      JOIN teams t ON a.team_id = t.id
      JOIN domains d ON a.domain_id = d.id
      WHERE a.completed = true
      ORDER BY d.name, t.created_at
    `);

    res.json({
      assignments: result.rows,
      count: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/assignments/draw/status - Check draw status
assignmentsRouter.get("/draw/status", async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query(`
      SELECT 
        COUNT(*) as total_assignments,
        SUM(CASE WHEN confirmed = true THEN 1 ELSE 0 END) as confirmed_count,
        MAX(created_at) as last_draw
      FROM assignments
      WHERE completed = true
    `);

    const row = result.rows[0];
    const totalAssignments = parseInt(row.total_assignments, 10);

    res.json({
      drawn: totalAssignments > 0,
      totalAssignments,
      confirmedCount: parseInt(row.confirmed_count || 0, 10),
      lastDraw: row.last_draw,
      confirmationRate:
        totalAssignments > 0
          ? Math.round((parseInt(row.confirmed_count || 0, 10) / totalAssignments) * 100)
          : 0,
    });
  } catch (err) {
    next(err);
  }
});

// Phase 4: Confirm assignment
assignmentsRouter.post("/:id/confirm", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    logger.info("Assignment confirmation request", { assignmentId: id });

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const result = await client.query("SELECT * FROM assignments WHERE id = $1", [id]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: "Assignment not found" });
      }

      const assignment = result.rows[0];

      if (assignment.confirmed) {
        return res.status(409).json({ error: "Assignment already confirmed" });
      }

      // Generate confirmation token
      const confirmationToken = uuidv4();

      await client.query(
        "UPDATE assignments SET confirmed = true, confirmed_at = NOW(), confirmation_token = $1 WHERE id = $2",
        [confirmationToken, id],
      );

      await logActivity(client, "assignment_confirmed", "assignment", id, {
        teamId: assignment.team_id,
        domainId: assignment.domain_id,
      });

      await client.query("COMMIT");

      logger.info("Assignment confirmed", { assignmentId: id });

      res.json({
        message: "Assignment confirmed",
        confirmationToken,
        confirmedAt: new Date().toISOString(),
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

// DELETE /api/assignments/clear - Clear all assignments (admin only)
assignmentsRouter.delete(
  "/clear",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;

    try {
      logger.info("Clear assignments request", { adminId: req.admin.id });

      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const result = await client.query("SELECT COUNT(*) FROM assignments");
        const count = parseInt(result.rows[0].count, 10);

        await client.query("DELETE FROM assignments");

        await logActivity(client, "assignments_cleared", "lottery", "clear_" + Date.now(), {
          removedCount: count,
          adminId: req.admin.id,
        });

        await client.query("COMMIT");

        logger.info("Assignments cleared", { adminId: req.admin.id, count });

        res.json({
          message: "All assignments cleared",
          clearedCount: count,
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
  },
);

// GET /api/assignments/team/:teamId - Get team assignment
assignmentsRouter.get("/team/:teamId", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { teamId } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT 
        a.id,
        a.team_id,
        t.name as team_name,
        a.domain_id,
        d.name as domain_name,
        d.description,
        a.confirmed,
        a.confirmed_at,
        a.created_at
      FROM assignments a
      JOIN teams t ON a.team_id = t.id
      JOIN domains d ON a.domain_id = d.id
      WHERE a.team_id = $1 AND a.completed = true
    `,
      [teamId],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "No assignment found for team" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// GET /api/assignments/domain/:domainId - Get all teams in domain
assignmentsRouter.get("/domain/:domainId", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { domainId } = req.params;

  try {
    const result = await pool.query(
      `
      SELECT 
        a.id,
        t.registration_id,
        t.name as team_name,
        t.leader_phone,
        d.name as domain_name,
        a.confirmed,
        a.confirmed_at,
        json_agg(json_build_object(
          'name', m.name,
          'email', m.email,
          'branch', m.branch
        )) as members
      FROM assignments a
      JOIN teams t ON a.team_id = t.id
      JOIN domains d ON a.domain_id = d.id
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      WHERE a.domain_id = $1 AND a.completed = true
      GROUP BY a.id, t.id, d.id
      ORDER BY t.created_at
    `,
      [domainId],
    );

    res.json({
      domain: domainId,
      teams: result.rows,
      count: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});
