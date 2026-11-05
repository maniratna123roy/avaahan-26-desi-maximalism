import express from 'express';
import { z } from 'zod';
import { v4 as uuidv4 } from 'uuid';
import { AppError } from '../middleware/errorHandler.js';

export const teamsRouter = express.Router();

// Validation schemas
const MemberSchema = z.object({
  name: z.string().min(1, 'Name required').max(100),
  email: z.string().email('Invalid email'),
  academicYear: z.string().min(1, 'Academic year required'),
  branch: z.string().min(1, 'Branch required'),
});

const RegisterTeamSchema = z.object({
  teamName: z.string().min(1, 'Team name required').max(100),
  leaderPhone: z.string().regex(/^\d{10}$/, 'Phone must be 10 digits'),
  members: z.array(MemberSchema).min(2, 'Minimum 2 members').max(3, 'Maximum 3 members'),
});

// POST /api/teams - Register a new team
teamsRouter.post('/', async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const input = RegisterTeamSchema.parse(req.body);
    
    // Check registration capacity
    const countResult = await pool.query('SELECT COUNT(*) FROM teams');
    const teamCount = parseInt(countResult.rows[0].count, 10);
    const capacity = parseInt(process.env.REGISTRATION_CAPACITY || '100', 10);
    
    if (teamCount >= capacity) {
      return res.status(409).json({ error: 'Registration capacity reached' });
    }

    // Start transaction
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Create team
      const registrationId = `${process.env.REGISTRATION_ID_PREFIX || 'AVH-IDEA'}-${String(teamCount + 1).padStart(4, '0')}`;
      
      const teamResult = await client.query(
        'INSERT INTO teams (id, registration_id, name, leader_phone) VALUES ($1, $2, $3, $4) RETURNING *',
        [uuidv4(), registrationId, input.teamName, input.leaderPhone]
      );
      
      const team = teamResult.rows[0];

      // Create members
      for (let i = 0; i < input.members.length; i++) {
        const member = input.members[i];
        await client.query(
          'INSERT INTO members (id, team_id, name, email, academic_year, branch, is_leader) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [uuidv4(), team.id, member.name, member.email, member.academicYear, member.branch, i === 0]
        );
      }

      // Log activity
      await client.query(
        'INSERT INTO activity (id, action, entity_type, entity_id, details) VALUES ($1, $2, $3, $4, $5)',
        [uuidv4(), 'team_registered', 'team', team.id, JSON.stringify({ teamName: input.teamName })]
      );

      await client.query('COMMIT');

      res.status(201).json({
        teamId: team.id,
        registrationId: team.registration_id,
        message: 'Team registered successfully',
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({
        error: 'Validation failed',
        details: err.errors,
      });
    }
    next(err);
  }
});

// GET /api/teams - List all teams
teamsRouter.get('/', async (req, res, next) => {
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
        ) ORDER BY m.is_leader DESC) as members
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id
      GROUP BY t.id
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

// GET /api/teams/:id - Get single team
teamsRouter.get('/:id', async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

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
        ) ORDER BY m.is_leader DESC) as members
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id
      WHERE t.id = $1
      GROUP BY t.id
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Team not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// GET /api/teams/count/all - Get team count
teamsRouter.get('/count/all', async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query('SELECT COUNT(*) FROM teams');
    const count = parseInt(result.rows[0].count, 10);
    const capacity = parseInt(process.env.REGISTRATION_CAPACITY || '100', 10);

    res.json({
      registered: count,
      capacity,
      available: Math.max(0, capacity - count),
    });
  } catch (err) {
    next(err);
  }
});
