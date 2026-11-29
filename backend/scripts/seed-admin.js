
import pool from '../config/db.js';
import { HashPassword } from '../utils/password.js';

// Run this script to create the first admin account.
// Usage: node --env-file=.env scripts/seed-admin.js
//
// You MUST set ADMIN_SIGNUP_CODE in .env to protect this script.
// Never expose this endpoint publicly.

async function seedAdmin() {
    const code = process.env.ADMIN_SIGNUP_CODE;

    if (!code) {
        console.error('ERROR: ADMIN_SIGNUP_CODE is not set in .env');
        process.exit(1);
    }

    // Admin details — change these before running
    const adminName = process.env.ADMIN_NAME || 'HackGuard Admin';
    const adminEmail = process.env.ADMIN_EMAIL || 'admin@hackguard.ai';
    const adminPhone = process.env.ADMIN_PHONE || '0000000000';
    const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@1234';
    const adminInstitution = process.env.ADMIN_INSTITUTION || 'HackGuard AI Platform';

    if (adminPassword.length < 8) {
        console.error('ERROR: Admin password must be at least 8 characters');
        process.exit(1);
    }

    try {
        const passwordHash = await HashPassword(adminPassword);

        const result = await pool.query(
            `INSERT INTO users
                (name, email, phone_number, institution, password_hash, role)
             VALUES ($1, $2, $3, $4, $5, 'admin')
             ON CONFLICT DO NOTHING
             RETURNING id, name, email, role`,
            [
                adminName.trim(),
                adminEmail.trim().toLowerCase(),
                adminPhone.trim(),
                adminInstitution.trim(),
                passwordHash
            ]
        );

        if (result.rows.length === 0) {
            console.log(`Admin account already exists for email: ${adminEmail}`);
        } else {
            const admin = result.rows[0];
            console.log('Admin account created successfully:');
            console.log(`  ID:    ${admin.id}`);
            console.log(`  Name:  ${admin.name}`);
            console.log(`  Email: ${admin.email}`);
            console.log(`  Role:  ${admin.role}`);
            console.log(`\nLogin at: http://localhost:5173/login`);
            console.log(`Email: ${adminEmail}`);
            console.log(`Password: ${adminPassword}`);
        }

    } catch (error) {
        console.error('Seed error:', error.message);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

seedAdmin();
