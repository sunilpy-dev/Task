import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { pool } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      "SELECT DATABASE() AS databaseName"
    );
    const databaseName = rows[0]?.databaseName ?? null;

    return NextResponse.json({
      connected: true,
      databaseName,
    });
  } catch (error) {
    console.error("Database connection check failed:", error);
    return NextResponse.json(
      { connected: false, error: "Database connection failed" },
      { status: 500 }
    );
  }
}
