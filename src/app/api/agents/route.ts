import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";
import { initializeDatabase } from "@/lib/init-db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await initializeDatabase();

    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT id, name, skills, capacity FROM agents ORDER BY id ASC"
    );

    const agents = rows.map((row) => ({
      id: row.id as string,
      name: row.name as string,
      // Parsing MYSQL if it return the string.
      skills: (Array.isArray(row.skills)
        ? row.skills
        : JSON.parse(String(row.skills))) as string[],
      capacity: row.capacity as number,
    }));

    return NextResponse.json(agents);
  } catch (error) {
    console.error("GET /api/agents failed:", error);
    return NextResponse.json(
      { error: "Failed to fetch agents" },
      { status: 500 }
    );
  }
}
