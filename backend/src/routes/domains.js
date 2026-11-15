import express from "express";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import { verifyAdminToken, verifyAdminRole } from "../middleware/auth.js";
import { logger, logActivity } from "../utils/logger.js";

export const domainsRouter = express.Router();

const DomainSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  capacity: z.number().min(1).max(100),
});

// GET /api/domains - List all domains
domainsRouter.get("/", async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query('SELECT * FROM domains ORDER BY "order" ASC, name ASC');

    res.json({
      domains: result.rows,
      count: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/domains/:id - Get single domain
domainsRouter.get("/:id", async (req, res, next) => {
  const pool = req.app.locals.pool;
  const { id } = req.params;

  try {
    const result = await pool.query("SELECT * FROM domains WHERE id = $1", [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Domain not found" });
    }

    res.json(result.rows[0]);
  } catch (err) {
    next(err);
  }
});

// POST /api/domains - Create domain (admin only)
domainsRouter.post(
  "/",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;

    try {
      const input = DomainSchema.parse(req.body);

      const result = await pool.query(
        "INSERT INTO domains (id, name, description, capacity) VALUES ($1, $2, $3, $4) RETURNING *",
        [uuidv4(), input.name, input.description || null, input.capacity],
      );

      const client = await pool.connect();
      try {
        await logActivity(client, "domain_created", "domain", result.rows[0].id, {
          name: input.name,
          capacity: input.capacity,
          adminId: req.admin.id,
        });
      } finally {
        client.release();
      }

      logger.info("Domain created", { domainId: result.rows[0].id, name: input.name });

      res.status(201).json(result.rows[0]);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation failed", details: err.errors });
      }
      next(err);
    }
  },
);

// PUT /api/domains/:id - Update domain
domainsRouter.put(
  "/:id",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;
    const { id } = req.params;

    try {
      const input = DomainSchema.partial().parse(req.body);

      const currentDomain = await pool.query("SELECT * FROM domains WHERE id = $1", [id]);
      if (currentDomain.rows.length === 0) {
        return res.status(404).json({ error: "Domain not found" });
      }

      const domain = currentDomain.rows[0];
      const updatedName = input.name || domain.name;
      const updatedDescription =
        input.description !== undefined ? input.description : domain.description;
      const updatedCapacity = input.capacity || domain.capacity;

      const result = await pool.query(
        "UPDATE domains SET name = $1, description = $2, capacity = $3, updated_at = NOW() WHERE id = $4 RETURNING *",
        [updatedName, updatedDescription, updatedCapacity, id],
      );

      logger.info("Domain updated", { domainId: id });

      res.json(result.rows[0]);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ error: "Validation failed", details: err.errors });
      }
      next(err);
    }
  },
);

// DELETE /api/domains/:id - Delete domain
domainsRouter.delete(
  "/:id",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;
    const { id } = req.params;

    try {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");

        const domainResult = await client.query("SELECT * FROM domains WHERE id = $1", [id]);
        if (domainResult.rows.length === 0) {
          return res.status(404).json({ error: "Domain not found" });
        }

        // Check if domain has assignments
        const assignmentCount = await client.query(
          "SELECT COUNT(*) FROM assignments WHERE domain_id = $1",
          [id],
        );
        if (parseInt(assignmentCount.rows[0].count, 10) > 0) {
          return res.status(409).json({ error: "Cannot delete domain with active assignments" });
        }

        await client.query("DELETE FROM domains WHERE id = $1", [id]);

        await logActivity(client, "domain_deleted", "domain", id, {
          adminId: req.admin.id,
        });

        await client.query("COMMIT");

        logger.info("Domain deleted", { domainId: id });
        res.json({ message: "Domain deleted successfully" });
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
