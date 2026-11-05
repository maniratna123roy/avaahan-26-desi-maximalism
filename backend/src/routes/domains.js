import express from 'express';

export const domainsRouter = express.Router();

// GET /api/domains - List all domains
domainsRouter.get('/', async (req, res, next) => {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query(`
      SELECT 
        id,
        name,
        description,
        capacity,
        active,
        display_order,
        created_at,
        updated_at
      FROM domains
      WHERE active = true
      ORDER BY display_order ASC
    `);

    res.json({
      domains: result.rows,
      count: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/domains/:id - Get single domain
domainsRouter.get('/:id', async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    const result = await pool.query(`
      SELECT 
        id,
        name,
        description,
        capacity,
        active,
        display_order,
        created_at,
        updated_at
      FROM domains
      WHERE id = $1
    `, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Domain not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});
