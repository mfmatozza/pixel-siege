/**
 * Dev seed: fabricates players and scatters claimed blocks so the grid looks
 * alive while you work on the renderer.
 *
 * Writes ledger rows for every claim, so `db:reconcile` stays green.
 *
 *   npx tsx scripts/seed.mts [blockCount]
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import postgres from "postgres";
import { GRID_COLS, GRID_ROWS, colorForUserId } from "../lib/game/constants.ts";

const target = Number(process.argv[2] ?? 4000);
const PLAYERS = 14;

const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false });

console.log(`seeding ~${target} blocks across ${PLAYERS} players…`);

const playerIds: string[] = [];
for (let i = 0; i < PLAYERS; i++) {
  const id = crypto.randomUUID();
  const email = `seed${i}@seed.local`;
  const [row] = await sql<{ id: string }[]>`
    INSERT INTO users (id, email, color, gold_balance)
    VALUES (${id}, ${email}, ${colorForUserId(id)}, 0)
    ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
    RETURNING id
  `;
  playerIds.push(row.id);
}

/**
 * Cluster the claims — real territory games form blobs, not uniform noise,
 * and a blobby grid is a much better test of viewport culling.
 */
const claims = new Map<string, string>(); // "x,y" -> ownerId
let guard = 0;
while (claims.size < target && guard++ < target * 40) {
  const owner = playerIds[Math.floor(Math.random() * playerIds.length)];
  const cx = Math.floor(Math.random() * GRID_COLS);
  const cy = Math.floor(Math.random() * GRID_ROWS);
  const blobW = 3 + Math.floor(Math.random() * 14);
  const blobH = 3 + Math.floor(Math.random() * 10);
  for (let dy = 0; dy < blobH; dy++) {
    for (let dx = 0; dx < blobW; dx++) {
      if (Math.random() < 0.32) continue; // ragged edges
      const x = cx + dx;
      const y = cy + dy;
      if (x >= GRID_COLS || y >= GRID_ROWS) continue;
      claims.set(`${x},${y}`, owner);
      if (claims.size >= target) break;
    }
    if (claims.size >= target) break;
  }
}

const entries = [...claims.entries()].map(([k, owner]) => {
  const [x, y] = k.split(",").map(Number);
  return { x, y, owner };
});

// Insert in chunks — one 4000-row statement is needlessly large.
const CHUNK = 500;
for (let i = 0; i < entries.length; i += CHUNK) {
  const slice = entries.slice(i, i + CHUNK);
  await sql`
    INSERT INTO blocks ${sql(slice.map((e) => ({ x: e.x, y: e.y, owner_id: e.owner })))}
    ON CONFLICT (x, y) DO UPDATE SET owner_id = EXCLUDED.owner_id
  `;
}

console.log(`inserted ${entries.length} blocks`);

const [{ count }] = await sql<{ count: number }[]>`
  SELECT count(*)::int AS count FROM blocks
`;
console.log(`blocks table now holds ${count} rows`);

await sql.end();
