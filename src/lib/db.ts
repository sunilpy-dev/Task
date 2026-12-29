import mysql from "mysql2/promise";

const globalForMysql = globalThis as typeof globalThis & {
  mysqlPool?: mysql.Pool;
};

function createPool() {
  const createdPool = mysql.createPool({
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "quickops",
    // All DATETIME values are stored and read as UTC (no local timezone conversion).
    timezone: "Z",
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  // Ensure every MySQL session opened by the pool operates in UTC.
  createdPool.on("connection", (connection) => {
    connection.query("SET time_zone = '+00:00'");
  });

  return createdPool;
}

// Reuse the same MySQL pool across Next.js hot reloads in development
// so we do not open extra database connections on every file save.
export const pool = globalForMysql.mysqlPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalForMysql.mysqlPool = pool;
}
