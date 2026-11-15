import express from "express";
import { verifyAdminToken, verifyAdminRole } from "../middleware/auth.js";
import { logger } from "../utils/logger.js";
// import { stringify } from 'csv-stringify/sync'; // Temporarily disabled - using simple CSV generation instead
import ExcelJS from "exceljs";

export const reportingRouter = express.Router();

// Phase 5: Advanced statistics
reportingRouter.get("/stats/advanced", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    // Team statistics
    const teamStats = await pool.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '1 day' THEN 1 END) as last_24h,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '7 days' THEN 1 END) as last_7d,
        COUNT(CASE WHEN created_at > NOW() - INTERVAL '30 days' THEN 1 END) as last_30d
      FROM teams WHERE deleted_at IS NULL
    `);

    // Member statistics
    const memberStats = await pool.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(DISTINCT team_id) as unique_teams,
        COUNT(CASE WHEN is_leader = true THEN 1 END) as leaders
      FROM members WHERE deleted_at IS NULL
    `);

    // Branch distribution
    const branchDist = await pool.query(`
      SELECT 
        branch,
        COUNT(*) as count,
        ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
      FROM members 
      WHERE deleted_at IS NULL
      GROUP BY branch
      ORDER BY count DESC
    `);

    // Academic year distribution
    const yearDist = await pool.query(`
      SELECT 
        academic_year,
        COUNT(*) as count,
        ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
      FROM members 
      WHERE deleted_at IS NULL
      GROUP BY academic_year
      ORDER BY academic_year
    `);

    // Domain allocation statistics
    const domainStats = await pool.query(`
      SELECT 
        d.id,
        d.name,
        d.capacity,
        COUNT(a.id) as allocated,
        ROUND(COUNT(a.id) * 100.0 / NULLIF(d.capacity, 0), 2) as utilization,
        SUM(CASE WHEN a.confirmed = true THEN 1 ELSE 0 END) as confirmed
      FROM domains d
      LEFT JOIN assignments a ON d.id = a.domain_id
      GROUP BY d.id
      ORDER BY d.name
    `);

    // Registration growth
    const registrationGrowth = await pool.query(`
      SELECT 
        DATE(created_at) as date,
        COUNT(*) as registrations,
        SUM(COUNT(*)) OVER (ORDER BY DATE(created_at)) as cumulative
      FROM teams 
      WHERE deleted_at IS NULL
      GROUP BY DATE(created_at)
      ORDER BY date
    `);

    logger.info("Advanced stats generated", { adminId: req.admin?.id });

    res.json({
      teamStats: teamStats.rows[0],
      memberStats: memberStats.rows[0],
      branchDistribution: branchDist.rows,
      yearDistribution: yearDist.rows,
      domainUtilization: domainStats.rows,
      registrationGrowth: registrationGrowth.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Phase 5: Excel export
reportingRouter.get("/export/excel", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const workbook = new ExcelJS.Workbook();

    // Teams sheet
    const teamsSheet = workbook.addWorksheet("Teams");
    const teamsData = await pool.query(`
      SELECT 
        t.registration_id,
        t.name as team_name,
        t.leader_phone,
        t.created_at,
        d.name as domain_name,
        a.confirmed as assignment_confirmed
      FROM teams t
      LEFT JOIN assignments a ON t.id = a.team_id
      LEFT JOIN domains d ON a.domain_id = d.id
      WHERE t.deleted_at IS NULL
      ORDER BY t.registration_id
    `);

    teamsSheet.columns = [
      { header: "Registration ID", key: "registration_id" },
      { header: "Team Name", key: "team_name" },
      { header: "Leader Phone", key: "leader_phone" },
      { header: "Registered At", key: "created_at" },
      { header: "Assigned Domain", key: "domain_name" },
      { header: "Confirmed", key: "assignment_confirmed" },
    ];

    teamsSheet.addRows(teamsData.rows);
    teamsSheet.getColumn("created_at").numFmt = "yyyy-mm-dd hh:mm:ss";

    // Members sheet
    const membersSheet = workbook.addWorksheet("Members");
    const membersData = await pool.query(`
      SELECT 
        t.registration_id,
        m.name,
        m.email,
        m.academic_year,
        m.branch,
        CASE WHEN m.is_leader THEN 'Yes' ELSE 'No' END as is_leader
      FROM members m
      JOIN teams t ON m.team_id = t.id
      WHERE m.deleted_at IS NULL
      ORDER BY t.registration_id, m.is_leader DESC
    `);

    membersSheet.columns = [
      { header: "Team Registration", key: "registration_id" },
      { header: "Member Name", key: "name" },
      { header: "Email", key: "email" },
      { header: "Academic Year", key: "academic_year" },
      { header: "Branch", key: "branch" },
      { header: "Team Leader", key: "is_leader" },
    ];

    membersSheet.addRows(membersData.rows);

    // Statistics sheet
    const statsSheet = workbook.addWorksheet("Statistics");
    const stats = await pool.query(`
      SELECT 
        COUNT(DISTINCT t.id) as total_teams,
        COUNT(DISTINCT m.id) as total_members,
        COUNT(DISTINCT a.id) as total_assignments,
        SUM(CASE WHEN a.confirmed = true THEN 1 ELSE 0 END) as confirmed_assignments
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      LEFT JOIN assignments a ON t.id = a.team_id
      WHERE t.deleted_at IS NULL
    `);

    const statsRow = stats.rows[0];
    statsSheet.columns = [
      { header: "Metric", key: "metric" },
      { header: "Value", key: "value" },
    ];
    statsSheet.addRows([
      { metric: "Total Teams", value: statsRow.total_teams },
      { metric: "Total Members", value: statsRow.total_members },
      { metric: "Total Assignments", value: statsRow.total_assignments },
      { metric: "Confirmed Assignments", value: statsRow.confirmed_assignments },
    ]);

    // Domain breakdown sheet
    const domainSheet = workbook.addWorksheet("Domains");
    const domainData = await pool.query(`
      SELECT 
        d.name,
        d.capacity,
        COUNT(a.id) as assigned,
        COUNT(CASE WHEN a.confirmed = true THEN 1 END) as confirmed
      FROM domains d
      LEFT JOIN assignments a ON d.id = a.domain_id
      GROUP BY d.id
      ORDER BY d.name
    `);

    domainSheet.columns = [
      { header: "Domain", key: "name" },
      { header: "Capacity", key: "capacity" },
      { header: "Assigned", key: "assigned" },
      { header: "Confirmed", key: "confirmed" },
    ];

    domainSheet.addRows(domainData.rows);

    // Write to buffer
    const buffer = await workbook.xlsx.writeBuffer();

    res.set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.set("Content-Disposition", "attachment; filename=ideathon-report.xlsx");
    res.send(buffer);

    logger.info("Excel export generated", { adminId: req.admin.id });
  } catch (err) {
    next(err);
  }
});

// Phase 5: CSV export with detailed formatting
reportingRouter.get("/export/csv/detailed", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query(`
      SELECT 
        t.registration_id,
        t.name as team_name,
        t.leader_phone,
        t.created_at as registration_date,
        m.name as member_name,
        m.email,
        m.academic_year,
        m.branch,
        CASE WHEN m.is_leader THEN 'Team Leader' ELSE 'Member' END as role,
        d.name as domain_name,
        a.confirmed as assignment_confirmed,
        a.confirmed_at
      FROM teams t
      LEFT JOIN members m ON t.id = m.team_id AND m.deleted_at IS NULL
      LEFT JOIN assignments a ON t.id = a.team_id
      LEFT JOIN domains d ON a.domain_id = d.id
      WHERE t.deleted_at IS NULL
      ORDER BY t.registration_id, m.is_leader DESC
    `);

    // Simple CSV generation
    const columns = [
      "registration_id",
      "team_name",
      "leader_phone",
      "registration_date",
      "member_name",
      "email",
      "academic_year",
      "branch",
      "role",
      "domain_name",
      "assignment_confirmed",
      "confirmed_at",
    ];

    const csvRows = [columns.map((c) => `"${c}"`).join(",")];
    result.rows.forEach((row) => {
      const values = columns.map((col) => {
        const val = row[col];
        if (val === null || val === undefined) return '""';
        if (typeof val === "boolean") return val ? '"Yes"' : '"No"';
        if (val instanceof Date) return `"${val.toISOString().split("T")[0]}"`;
        return `"${String(val).replace(/"/g, '""')}"`;
      });
      csvRows.push(values.join(","));
    });
    const csv = csvRows.join("\n");

    res.set("Content-Type", "text/csv");
    res.set("Content-Disposition", "attachment; filename=ideathon-detailed.csv");
    res.send(csv);

    logger.info("Detailed CSV export generated", {
      adminId: req.admin.id,
      rows: result.rows.length,
    });
  } catch (err) {
    next(err);
  }
});

// Phase 5: Activity report
reportingRouter.get(
  "/activity",
  verifyAdminToken,
  verifyAdminRole(["admin", "super-admin"]),
  async (req, res, next) => {
    const pool = req.app.locals.pool;
    const { startDate, endDate, action } = req.query;

    try {
      let query = "SELECT * FROM activity WHERE 1=1";
      const params = [];

      if (startDate) {
        query += " AND created_at >= $" + (params.length + 1);
        params.push(new Date(startDate));
      }

      if (endDate) {
        query += " AND created_at <= $" + (params.length + 1);
        params.push(new Date(endDate));
      }

      if (action) {
        query += " AND action = $" + (params.length + 1);
        params.push(action);
      }

      query += " ORDER BY created_at DESC LIMIT 1000";

      const result = await pool.query(query, params);

      res.json({
        activities: result.rows,
        count: result.rows.length,
      });

      logger.info("Activity report generated", {
        adminId: req.admin.id,
        filters: { startDate, endDate, action },
        count: result.rows.length,
      });
    } catch (err) {
      next(err);
    }
  },
);

// Phase 5: Domain report
reportingRouter.get("/domains/report", verifyAdminToken, async (req, res, next) => {
  const pool = req.app.locals.pool;

  try {
    const result = await pool.query(`
      SELECT 
        d.id,
        d.name,
        d.description,
        d.capacity,
        COUNT(a.id) as allocated_teams,
        SUM(CASE WHEN a.confirmed = true THEN 1 ELSE 0 END) as confirmed_teams,
        ROUND(COUNT(a.id) * 100.0 / NULLIF(d.capacity, 0), 2) as utilization_percent,
        json_agg(json_build_object(
          'registrationId', t.registration_id,
          'teamName', t.name,
          'confirmed', a.confirmed
        )) as teams
      FROM domains d
      LEFT JOIN assignments a ON d.id = a.domain_id
      LEFT JOIN teams t ON a.team_id = t.id
      GROUP BY d.id
      ORDER BY d.name
    `);

    res.json({
      domains: result.rows,
      totalDomains: result.rows.length,
    });

    logger.info("Domain report generated", { adminId: req.admin.id });
  } catch (err) {
    next(err);
  }
});
