import fs from 'node:fs';
import path from 'node:path';
import pool from '../config/db.js';

const sqlPath = path.resolve('database/phase2_migration.sql');
const sql = fs.readFileSync(sqlPath, 'utf8');

try {
    await pool.query(sql);
    console.log('Phase 2 migration completed successfully.');
    process.exit(0);
} catch (err) {
    console.error('Phase 2 migration failed:', err);
    process.exit(1);
}
