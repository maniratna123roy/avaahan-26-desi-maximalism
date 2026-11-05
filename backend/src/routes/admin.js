import express from 'express';
import { generateAdminToken, verifyAdminToken } from '../middleware/auth.js';
import { v4 as uuidv4 } from 'uuid';
import { stringify } from 'csv-stringify/sync';

export const adminRouter = express.Router();

// POST /api/admin/login - Admin authentication
adminRouter.post('/login', (req, res, next) => {
  try {
    const { password } = req.body;
    const adminPassword = process.env.ADMIN_PASSWORD || 'comeletsrise';

    if (!password || password !== adminPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    const token = generateAdminToken({ admin: true, timestamp: Date.now() });
    res.json({ token, expiresIn: '24h' });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/stats - Statistics
adminRouter.get('/stats', verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const teamCountResult = await pool.query('SELECT COUNT(*) FROM teams');
    const totalTeams = parseInt(teamCountResult.rows[0].count, 10);

    const membersResult = await pool.query('SELECT COUNT(*) FROM members');
    const totalMembers = parseInt(membersResult.rows[0].count, 10);

    const assignedResult = await pool.query('SELECT COUNT(*) FROM assignments WHERE status = \'confirmed\'');
    const assignedTeams = parseInt(assignedResult.rows[0].count, 10);

    const byBranchResult = await pool.query(`
      SELECT branch, COUNT(*) as count
      FROM members
      GROUP BY branch
      ORDER BY count DESC
    `);

    const byYearResult = await pool.query(`
      SELECT academic_year, COUNT(*) as count
      FROM members
      GROUP BY academic_year
      ORDER BY academic_year
    `);

    res.json({
      summary: {
        totalTeams,
        totalMembers,
        teamsAssigned: assignedTeams,
        teamsUnassigned: totalTeams - assignedTeams,
      },
      byBranch: byBranchResult.rows,
      byYear: byYearResult.rows,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/teams - Get all teams (admin view with extended details)
adminRouter.get('/teams', verifyAdminToken, async (req, res, next) => {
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
        (
          SELECT json_build_object(
            'domainId', a.domain_id,
            'domainName', d.name,
            'status', a.status
          )
          FROM assignments a
          LEFT JOIN domains d ON a.domain_id = d.id
          WHERE a.team_id = t.id AND a.status = 'confirmed'
          LIMIT 1
        ) as assignment
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id
      GROUP BY t.id
      ORDER BY t.created_at DESC
    `);

    res.json({ teams: result.rows });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/admin/teams/:id - Delete team (admin only)
adminRouter.delete('/teams/:id', verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Delete related assignments
      await client.query('DELETE FROM assignments WHERE team_id = $1', [id]);

      // Delete team (cascade deletes members)
      const result = await client.query('DELETE FROM teams WHERE id = $1 RETURNING *', [id]);

      if (result.rows.length === 0) {
        return res.status(404).json({ error: 'Team not found' });
      }

      // Log activity
      await client.query(
        'INSERT INTO activity (id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
        [uuidv4(), 'team_deleted', 'team', id, JSON.stringify({ teamName: result.rows[0].name })]
      );

      await client.query('COMMIT');

      res.json({ message: 'Team deleted successfully' });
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

// GET /api/admin/export/csv - Export teams as CSV
adminRouter.get('/export/csv', verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query(`
      SELECT 
        t.registration_id,
        t.name as team_name,
        t.leader_phone,
        json_agg(json_build_object(
          'name', m.name,
          'email', m.email,
          'year', m.academic_year,
          'branch', m.branch
        ) ORDER BY m.is_leader DESC) as members
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id
      GROUP BY t.id
      ORDER BY t.created_at DESC
    `);

    // Transform data for CSV
    const csvRows = [];
    csvRows.push(['Registration ID', 'Team Name', 'Leader Phone', 'Member 1', 'Email 1', 'Year 1', 'Branch 1', 'Member 2', 'Email 2', 'Year 2', 'Branch 2', 'Member 3', 'Email 3', 'Year 3', 'Branch 3']);

    for (const team of result.rows) {
      const row = [
        team.registration_id,
        team.team_name,
        team.leader_phone,
      ];

      for (let i = 0; i < 3; i++) {
        if (team.members[i]) {
          row.push(team.members[i].name);
          row.push(team.members[i].email);
          row.push(team.members[i].year);
          row.push(team.members[i].branch);
        } else {
          row.push('', '', '', '');
        }
      }

      csvRows.push(row);
    }

    const csv = stringify(csvRows);

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="ideathon-teams-${Date.now()}.csv"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/activity - Audit log
adminRouter.get('/activity', verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query(`
      SELECT 
        id,
        action,
        entity_type,
        entity_id,
        details,
        created_at
      FROM activity
      ORDER BY created_at DESC
      LIMIT 100
    `);

    res.json({ activity: result.rows });
  } catch (err) {
    next(err);
  }
});
