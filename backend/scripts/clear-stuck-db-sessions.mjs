// Ends database sessions that are stuck "idle in transaction" (they keep rows locked
// and make UPDATE queries hang). Safe to run: only stuck sessions of this database are closed.
//
//   cd backend
//   node --env-file=.env scripts/clear-stuck-db-sessions.mjs
import pool from '../config/db.js';

try {
    const stuck = await pool.query(
        `SELECT pid, state, now() - state_change AS idle_for, left(query, 80) AS last_query
         FROM pg_stat_activity
         WHERE datname = current_database()
           AND pid <> pg_backend_pid()
           AND state IN ('idle in transaction', 'idle in transaction (aborted)')`
    );

    if (stuck.rows.length === 0) {
        console.log('No stuck sessions found.');
    } else {
        console.table(stuck.rows);
        const ended = await pool.query(
            `SELECT pg_terminate_backend(pid) AS ended
             FROM pg_stat_activity
             WHERE datname = current_database()
               AND pid <> pg_backend_pid()
               AND state IN ('idle in transaction', 'idle in transaction (aborted)')`
        );
        console.log(`Ended ${ended.rows.filter((r) => r.ended).length} stuck session(s).`);
    }

    // Anything still waiting on a lock?
    const waiting = await pool.query(
        `SELECT pid, wait_event_type, wait_event, left(query, 80) AS query
         FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'`
    );
    console.log(waiting.rows.length ? 'Queries still waiting on a lock:' : 'No queries are waiting on a lock.');
    if (waiting.rows.length) console.table(waiting.rows);
} catch (error) {
    console.error('Could not check the database:', error.code || error.message);
    process.exitCode = 1;
} finally {
    await pool.end();
}
