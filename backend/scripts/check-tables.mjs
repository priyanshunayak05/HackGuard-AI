// Check existing tables
import pool from '../config/db.js';

try {
    const r = await pool.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name"
    );
    console.log('Existing tables:', r.rows.map(x => x.table_name).join(', ') || 'NONE - run full schema first');
} catch(e) {
    console.error('DB error:', e.message);
} finally {
    await pool.end();
}
