import fs from 'node:fs';
import pool from '../config/db.js';

// Run from the backend folder:  node --env-file=.env scripts/run-phase4-migration.mjs
const sql = fs.readFileSync(new URL('../database/phase4_resubmission_migration.sql', import.meta.url), 'utf8');

try {
    await pool.query(sql);
    console.log('Phase 4 migration completed successfully.');
    process.exit(0);
} catch (err) {
    console.error('Phase 4 migration failed:', err);
    process.exit(1);
}
