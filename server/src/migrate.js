// Creates the tables in schema.sql. Safe to run more than once.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';

const sql = readFileSync(fileURLToPath(new URL('../schema.sql', import.meta.url)), 'utf8');
const statements = sql
  .split(/;\s*$/m)
  .map((s) => s.replace(/^\s*--.*$/gm, '').trim())
  .filter(Boolean);

for (const s of statements) await pool.query(s);
console.log(`Applied ${statements.length} statements.`);
await pool.end();
