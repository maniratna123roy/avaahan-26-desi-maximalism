export async function health(req, res) {
  const pool = req.app.locals.pool;
  
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({
      status: 'ok',
      timestamp: result.rows[0].now,
      uptime: process.uptime(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      error: 'Database connection failed',
    });
  }
}
