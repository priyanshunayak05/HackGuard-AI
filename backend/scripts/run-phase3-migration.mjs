import fs from 'node:fs';
import pool from '../config/db.js';

// Run from the backend folder:  node --env-file=.env scripts/run-phase3-migration.mjs
const sql = fs.readFileSync(new URL('../database/phase3_llm_migration.sql', import.meta.url), 'utf8');

try {
    await pool.query(sql);
    console.log('Phase 3 migration completed successfully.');
    process.exit(0);
} catch (err) {
    console.error('Phase 3 migration failed:', err);
    process.exit(1);
}
