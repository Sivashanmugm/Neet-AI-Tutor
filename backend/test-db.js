
import pool from "./config/db.js";

async function testDatabase() {
  try {
    const result = await pool.query(
      "SELECT current_database(), version();"
    );

    console.log("Database connection successful!");
    console.log("Database:", result.rows[0].current_database);
    console.log("PostgreSQL:", result.rows[0].version);
  } catch (error) {
    console.error("Database connection failed:", error.message);
  } finally {
    await pool.end();
  }
}

testDatabase();
