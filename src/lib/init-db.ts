import type { RowDataPacket } from "mysql2";
import { pool } from "./db";

const SEED_META_KEY = "initial_seed_completed";

// Timestamp assumption:
// All DATETIME values in MySQL are stored in UTC without timezone offset conversion.
// The pool sets `timezone: "Z"` and each session runs `SET time_zone = '+00:00'`.
const SEED_AGENTS = [
  { id: "A1", name: "Anika", skills: ["api", "ui"], capacity: 4 },
  { id: "A2", name: "Dev", skills: ["api", "data"], capacity: 5 },
  { id: "A3", name: "Mira", skills: ["ui", "data"], capacity: 3 },
] as const;

const SEED_REQUESTS = [
  {
    id: "R101",
    title: "Production API timeout",
    priority: 1,
    createdAt: "2026-11-10 09:00:00",
    skill: "api",
    effortPoints: 3,
  },
  {
    id: "R102",
    title: "Dashboard layout broken",
    priority: 2,
    createdAt: "2026-11-10 09:10:00",
    skill: "ui",
    effortPoints: 2,
  },
  {
    id: "R103",
    title: "Daily export failing",
    priority: 1,
    createdAt: "2026-11-10 09:20:00",
    skill: "data",
    effortPoints: 2,
  },
  {
    id: "R104",
    title: "Add API filter",
    priority: 3,
    createdAt: "2026-11-10 09:30:00",
    skill: "api",
    effortPoints: 1,
  },
  {
    id: "R105",
    title: "Security review request",
    priority: 1,
    createdAt: "2026-11-10 09:40:00",
    skill: "security",
    effortPoints: 1,
  },
  {
    id: "R106",
    title: "API retry handling",
    priority: 2,
    createdAt: "2026-11-10 09:50:00",
    skill: "api",
    effortPoints: 3,
  },
  {
    id: "R107",
    title: "Mobile navigation issue",
    priority: 2,
    createdAt: "2026-11-10 10:00:00",
    skill: "ui",
    effortPoints: 2,
  },
  {
    id: "R108",
    title: "Data cleanup",
    priority: 2,
    createdAt: "2026-11-10 10:10:00",
    skill: "data",
    effortPoints: 3,
  },
  {
    id: "R109",
    title: "Export field mapping",
    priority: 3,
    createdAt: "2026-11-10 10:20:00",
    skill: "data",
    effortPoints: 1,
  },
] as const;

export async function initializeDatabase(): Promise<{ seeded: boolean }> {
  const connection = await pool.getConnection();

  try {
    // Ensure UTC session timezone for this initialization connection.
    await connection.query("SET time_zone = '+00:00'");

    // DDL statements auto-commit in MySQL, so run them before the seed transaction.
    // IF NOT EXISTS allows safe retries if a previous run stopped partway through.
    await connection.query(`
      CREATE TABLE IF NOT EXISTS agents (
        id VARCHAR(50) NOT NULL,
        name VARCHAR(100) NOT NULL,
        skills JSON NOT NULL,
        capacity INT NOT NULL,
        PRIMARY KEY (id),
        CONSTRAINT chk_agents_capacity_non_negative CHECK (capacity >= 0)
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS requests (
        id VARCHAR(50) NOT NULL,
        title VARCHAR(120) NOT NULL,
        priority INT NOT NULL,
        created_at DATETIME NOT NULL,
        skill VARCHAR(50) NOT NULL,
        effort_points INT NOT NULL,
        assigned_agent_id VARCHAR(50) NULL,
        unassigned_reason VARCHAR(255) NULL,
        PRIMARY KEY (id),
        CONSTRAINT chk_requests_priority CHECK (priority IN (1, 2, 3)),
        CONSTRAINT chk_requests_effort_points CHECK (effort_points BETWEEN 1 AND 5),
        CONSTRAINT fk_requests_assigned_agent
          FOREIGN KEY (assigned_agent_id) REFERENCES agents(id)
          ON DELETE SET NULL
          ON UPDATE CASCADE,
        INDEX idx_requests_priority_created (priority, created_at),
        INDEX idx_requests_assigned_agent (assigned_agent_id)
      )
    `);

    await connection.query(`
      CREATE TABLE IF NOT EXISTS app_meta (
        meta_key VARCHAR(50) NOT NULL,
        meta_value VARCHAR(255) NOT NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (meta_key)
      )
    `);

    // Ensure the tracking row exists before locking it in the transaction.
    await connection.execute(
      "INSERT IGNORE INTO app_meta (meta_key, meta_value) VALUES (?, ?)",
      [SEED_META_KEY, "pending"]
    );

    await connection.beginTransaction();

    try {
      const [metaRows] = await connection.execute<RowDataPacket[]>(
        "SELECT meta_value FROM app_meta WHERE meta_key = ? FOR UPDATE",
        [SEED_META_KEY]
      );

      // Skip seeding once completed so restarts and manual deletes are preserved.
      if (metaRows[0]?.meta_value === "true") {
        await connection.commit();
        return { seeded: false };
      }

      // INSERT IGNORE ensures partial pre-existing rows are never overwritten.
      for (const agent of SEED_AGENTS) {
        await connection.execute(
          "INSERT IGNORE INTO agents (id, name, skills, capacity) VALUES (?, ?, ?, ?)",
          [agent.id, agent.name, JSON.stringify(agent.skills), agent.capacity]
        );
      }

      for (const req of SEED_REQUESTS) {
        await connection.execute(
          `INSERT IGNORE INTO requests
            (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
           VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
          [
            req.id,
            req.title,
            req.priority,
            req.createdAt,
            req.skill,
            req.effortPoints,
          ]
        );
      }

      await connection.execute(
        "UPDATE app_meta SET meta_value = ? WHERE meta_key = ?",
        ["true", SEED_META_KEY]
      );

      await connection.commit();
      return { seeded: true };
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } finally {
    connection.release();
  }
}
