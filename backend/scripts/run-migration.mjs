// Full database setup runner
// Run with: node --env-file=.env scripts/run-migration.mjs
import pool from '../config/db.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const sql = readFileSync(join(__dirname, '../database/migration.sql'), 'utf8');

console.log('Running HackGuard AI database setup...');
try {
    await pool.query(sql);
    console.log('✅ Database setup completed successfully');
} catch (err) {
    console.error('❌ Setup error:', err.message);
    if (err.detail) console.error('   Detail:', err.detail);
    process.exit(1);
} finally {
    await pool.end();
}
