import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { default: pool } = await import('../config/db.js');

// Clears all hackathons, teams, invitations, join requests, registrations, criteria, and submissions
// while PRESERVING all accounts in `users`.
try {
    await pool.query(`
        TRUNCATE TABLE
            evaluation_reports,
            repo_inspections,
            submissions,
            team_join_requests,
            hackathon_registrations,
            team_invitations,
            team_members,
            teams,
            evaluation_criteria,
            hackathons
        RESTART IDENTITY CASCADE;
    `);
    const users = await pool.query(`SELECT id, name, email, role FROM users ORDER BY id`);
    console.log('Database cleared (users preserved):');
    console.table(users.rows);
    process.exit(0);
} catch (err) {
    console.error('Reset failed:', err);
    process.exit(1);
}
