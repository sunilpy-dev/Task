import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { assignRequests } from "@/lib/assignment";
import { pool } from "@/lib/db";
import { initializeDatabase } from "@/lib/init-db";

export const dynamic = "force-dynamic";

export async function POST() {
  let connection;

  try {
    await initializeDatabase();
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // Lock rows in a consistent order (agents, then requests by id) to prevent
    // concurrent assignment runs from producing inconsistent results or deadlocks
    const [agentRows] = await connection.query<RowDataPacket[]>(
      "SELECT id, skills, capacity FROM agents ORDER BY id ASC FOR UPDATE"
    );

    const [requestRows] = await connection.query<RowDataPacket[]>(
      `SELECT
        id,
        priority,
        created_at,
        skill,
        effort_points,
        assigned_agent_id,
        unassigned_reason
      FROM requests
      ORDER BY id ASC
      FOR UPDATE`
    );

    const agents = agentRows.map((row) => ({
      id: row.id as string,
      skills: (Array.isArray(row.skills)
        ? row.skills
        : JSON.parse(String(row.skills))) as string[],
      capacity: row.capacity as number,
    }));

    const currentReasonById = new Map<string, string | null>();
    const requests = requestRows.map((row) => {
      const id = row.id as string;
      currentReasonById.set(id, (row.unassigned_reason as string | null) ?? null);
      return {
        id,
        priority: row.priority as number,
        createdAt: row.created_at as Date | string,
        skill: row.skill as string,
        effortPoints: row.effort_points as number,
        assignedAgentId: (row.assigned_agent_id as string | null) ?? null,
      };
    });

    // Running the deterministic assignment logic on the locked snapshot
    const result = assignRequests(agents, requests);

    // Only update unassigned requests whose assignment or reason actually changed.
    // This preserves maintains assignments and makes repeated runs no-ops in the mysql.
    for (const decision of result.decisions) {
      if (decision.assignedAgentId !== null) {
        await connection.execute(
          `UPDATE requests
           SET assigned_agent_id = ?, unassigned_reason = NULL
           WHERE id = ? AND assigned_agent_id IS NULL`,
          [decision.assignedAgentId, decision.requestId]
        );
      } else if (
        decision.unassignedReason !==
        currentReasonById.get(decision.requestId)
      ) {
        await connection.execute(
          `UPDATE requests
           SET unassigned_reason = ?
           WHERE id = ? AND assigned_agent_id IS NULL`,
          [decision.unassignedReason, decision.requestId]
        );
      }
    }

    await connection.commit();

    // assignedCount gives newly assigned requests in this run.
    return NextResponse.json({
      success: true,
      assignedCount: result.assignedCount,
      unassignedCount: result.unassignedCount,
      unassignedRequests: result.unassignedRequests,
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {
        
      }
    }
    console.error("POST /api/assignments failed:", error);
    return NextResponse.json(
      { error: "Failed to run assignments" },
      { status: 500 }
    );
  } finally {
    if (connection) {
      connection.release();
    }
  }
}
