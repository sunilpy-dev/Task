import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";
import { initializeDatabase } from "@/lib/init-db";

export const dynamic = "force-dynamic";

const ALLOWED_SKILLS = new Set(["api", "ui", "data", "security"]);

function toUtcIsoString(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString();
  }
  return new Date(value.replace(" ", "T") + "Z").toISOString();
}

export async function GET() {
  // Fetch all requests in queue order (priority, createdAt, then id)
  try {
    await initializeDatabase();

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT
        id,
        title,
        priority,
        created_at,
        skill,
        effort_points,
        assigned_agent_id,
        unassigned_reason
      FROM requests
      ORDER BY priority ASC, created_at ASC, id ASC`
    );

    const requests = rows.map((row) => ({
      id: row.id as string,
      title: row.title as string,
      priority: row.priority as number,
      createdAt: toUtcIsoString(row.created_at as Date | string),
      skill: row.skill as string,
      effortPoints: row.effort_points as number,
      assignedAgentId: (row.assigned_agent_id as string | null) ?? null,
      unassignedReason: (row.unassigned_reason as string | null) ?? null,
    }));

    return NextResponse.json(requests);
  } catch (error) {
    console.error("GET /api/requests failed:", error);
    return NextResponse.json(
      { error: "Failed to fetch requests" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;

  // Parse and verify the incoming JSON body before validating fields
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON" },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object" },
      { status: 400 }
    );
  }

  const input = body as Record<string, unknown>;
  const errors: string[] = [];

  let trimmedTitle = "";
  if (typeof input.title !== "string") {
    errors.push("title is required and must be a string");
  } else {
    trimmedTitle = input.title.trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 120) {
      errors.push("title must be between 3 and 120 characters");
    }
  }

  if (
    typeof input.priority !== "number" ||
    !Number.isInteger(input.priority) ||
    input.priority < 1 ||
    input.priority > 3
  ) {
    errors.push("priority is required and must be an integer (1, 2, or 3)");
  }

  if (typeof input.skill !== "string" || !ALLOWED_SKILLS.has(input.skill)) {
    errors.push(
      "skill is required and must be one of: api, ui, data, security"
    );
  }

  if (
    typeof input.effortPoints !== "number" ||
    !Number.isInteger(input.effortPoints) ||
    input.effortPoints < 1 ||
    input.effortPoints > 5
  ) {
    errors.push(
      "effortPoints is required and must be an integer between 1 and 5"
    );
  }

  if (errors.length > 0) {
    return NextResponse.json({ error: errors.join("; ") }, { status: 400 });
  }

  const priority = input.priority as number;
  const skill = input.skill as string;
  const effortPoints = input.effortPoints as number;

  // Always generate id and UTC createdAt on the server ignore any client-provided values
  // Clear milliseconds so the response matches mysql DATETIME precision
  const id = `R-${randomUUID()}`;
  const now = new Date();
  now.setUTCMilliseconds(0);
  const createdAtIso = now.toISOString();
  const createdAtSql = createdAtIso.slice(0, 19).replace("T", " ");

  // Save the new request as unassigned using parameterized SQL
  try {
    await initializeDatabase();

    await pool.execute(
      `INSERT INTO requests
        (id, title, priority, created_at, skill, effort_points, assigned_agent_id, unassigned_reason)
       VALUES (?, ?, ?, ?, ?, ?, NULL, NULL)`,
      [id, trimmedTitle, priority, createdAtSql, skill, effortPoints]
    );

    return NextResponse.json(
      {
        id,
        title: trimmedTitle,
        priority,
        createdAt: createdAtIso,
        skill,
        effortPoints,
        assignedAgentId: null,
        unassignedReason: null,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/requests failed:", error);
    return NextResponse.json(
      { error: "Failed to create request" },
      { status: 500 }
    );
  }
}
