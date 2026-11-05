import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { verifyAdminToken } from '../middleware/auth.js';

export const assignmentsRouter = express.Router();

// GET /api/assignments - List all assignments
assignmentsRouter.get('/', async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query(`
      SELECT 
        a.id,
        a.team_id,
        a.domain_id,
        a.status,
        a.confirmed_at,
        a.draw_id,
        a.created_at,
        t.registration_id as team_registration_id,
        t.name as team_name,
        d.name as domain_name
      FROM assignments a
      LEFT JOIN teams t ON a.team_id = t.id
      LEFT JOIN domains d ON a.domain_id = d.id
      ORDER BY a.created_at DESC
    `);

    res.json({
      assignments: result.rows,
      count: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/assignments/draw - Run lottery draw
assignmentsRouter.post('/draw', verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Check if draw already exists
      const existingDrawResult = await client.query(`
        SELECT draw_id FROM assignments WHERE status = 'confirmed' LIMIT 1
      `);
      
      if (existingDrawResult.rows.length > 0) {
        return res.status(409).json({ 
          error: 'Lottery already completed',
          message: 'Previous draw results still exist. Clear them first.' 
        });
      }

      // Get all eligible teams (not yet assigned)
      const teamsResult = await client.query(`
        SELECT id FROM teams
        WHERE id NOT IN (SELECT team_id FROM assignments WHERE status = 'confirmed')
        ORDER BY random()
      `);

      const teams = teamsResult.rows;
      const drawId = uuidv4();

      // Get domains with capacity
      const domainsResult = await client.query(`
        SELECT id, capacity FROM domains WHERE active = true ORDER BY display_order ASC
      `);

      const domains = domainsResult.rows;
      let teamIndex = 0;
      const assignments = [];

      // Allocate teams to domains
      for (const domain of domains) {
        for (let i = 0; i < domain.capacity; i++) {
          if (teamIndex < teams.length) {
            const teamId = teams[teamIndex].id;
            const assignmentId = uuidv4();

            await client.query(
              'INSERT INTO assignments (id, team_id, domain_id, status, draw_id, confirmed_at) VALUES ($1, $2, $3, $4, $5, $6)',
              [assignmentId, teamId, domain.id, 'confirmed', drawId, new Date().toISOString()]
            );

            assignments.push({
              id: assignmentId,
              teamId,
              domainId: domain.id,
            });

            teamIndex++;
          }
        }
      }

      // Allocate remaining teams (if any) to domains with space
      while (teamIndex < teams.length) {
        for (const domain of domains) {
          if (teamIndex < teams.length) {
            const teamId = teams[teamIndex].id;
            const assignmentId = uuidv4();

            await client.query(
              'INSERT INTO assignments (id, team_id, domain_id, status, draw_id, confirmed_at) VALUES ($1, $2, $3, $4, $5, $6)',
              [assignmentId, teamId, domain.id, 'confirmed', drawId, new Date().toISOString()]
            );

            assignments.push({
              id: assignmentId,
              teamId,
              domainId: domain.id,
            });

            teamIndex++;
          }
        }
      }

      // Log activity
      await client.query(
        'INSERT INTO activity (id, action, entity_type, details) VALUES ($1, $2, $3, $4)',
        [uuidv4(), 'lottery_completed', 'draw', JSON.stringify({ drawId, teamCount: teams.length, assignmentCount: assignments.length })]
      );

      await client.query('COMMIT');

      res.status(201).json({
        drawId,
        teamsAllocated: assignments.length,
        totalDomains: domains.length,
        message: 'Lottery draw completed successfully',
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
});

// GET /api/assignments/draw/status - Get draw status
assignmentsRouter.get('/draw/status', async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query(`
      SELECT COUNT(*) FROM assignments WHERE status = 'confirmed'
    `);

    const confirmedCount = parseInt(result.rows[0].count, 10);

    res.json({
      drawCompleted: confirmedCount > 0,
      confirmedAssignments: confirmedCount,
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/assignments/clear - Clear all assignments (admin only)
assignmentsRouter.delete('/clear', verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    await pool.query('DELETE FROM assignments');

    await pool.query(
      'INSERT INTO activity (id, action, entity_type, details) VALUES ($1, $2, $3, $4)',
      [uuidv4(), 'assignments_cleared', 'draw', JSON.stringify({ timestamp: new Date().toISOString() })]
    );

    res.json({ message: 'All assignments cleared successfully' });
  } catch (err) {
    next(err);
  }
});
