import { Database } from "bun:sqlite";
import { resolve } from "node:path";

const dbPath = resolve("./data/test.db");
const db = new Database(dbPath);
db.exec("PRAGMA journal_mode = WAL");

Bun.serve({
  port: 3001,
  fetch(req) {
    const url = new URL(req.url);
    const match = url.pathname.match(/^\/user\/profile\/(\d+)$/);
    if (!match) return new Response("Not Found", { status: 404 });

    const id = Number(match[1]);
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(id);
    if (!row) return new Response("Not Found", { status: 404 });

    return new Response(JSON.stringify(row), {
      headers: { "Content-Type": "application/json" },
    });
  },
});

console.log("Server running on http://localhost:3001");
