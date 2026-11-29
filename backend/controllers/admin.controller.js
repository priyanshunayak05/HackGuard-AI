
import pool from '../config/db.js';

// Admin dashboard statistics and management endpoints

// ----------------------------------------------------------------
// DASHBOARD STATS
// ----------------------------------------------------------------
async function getDashboardStats(req, res) {
    try {
        const adminId = req.user.id;

        const result = await pool.query(
            `SELECT
                (SELECT COUNT(*)::int FROM hackathons WHERE created_by_admin_id = $1) AS total_hackathons,
                (SELECT COUNT(*)::int FROM hackathons WHERE created_by_admin_id = $1 AND published_status = 'published') AS published_hackathons,
                (SELECT COUNT(*)::int FROM hackathons WHERE created_by_admin_id = $1 AND published_status IN ('registration_open','ongoing')) AS active_hackathons,
                (SELECT COUNT(*)::int FROM hackathons WHERE created_by_admin_id = $1 AND published_status = 'completed') AS completed_hackathons,
                (SELECT COUNT(*)::int FROM users WHERE role = 'candidate') AS total_users,
                (SELECT COUNT(*)::int FROM teams) AS total_teams,
                (SELECT COUNT(*)::int FROM hackathon_registrations hr
                 JOIN hackathons h ON h.id = hr.hackathon_id
                 WHERE h.created_by_admin_id = $1) AS total_enrollments
            `,
            [adminId]
        );

        const stats = result.rows[0];

        return res.status(200).json({
            stats: {
                totalHackathons: stats.total_hackathons,
                publishedHackathons: stats.published_hackathons,
                activeHackathons: stats.active_hackathons,
                completedHackathons: stats.completed_hackathons,
                totalUsers: stats.total_users,
                totalTeams: stats.total_teams,
                totalEnrollments: stats.total_enrollments
            }
        });

    } catch (error) {
        console.error('Dashboard stats error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// LIST ALL PARTICIPANTS (Admin)
// ----------------------------------------------------------------
async function getParticipants(req, res) {
    try {
        const { search } = req.query;
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;

        let where = `u.role = 'candidate'`;
        const params = [];

        if (search && search.trim()) {
            params.push(`%${search.trim()}%`);
            where += ` AND (u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`;
        }

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total FROM users u WHERE ${where}`,
            params
        );

        params.push(limit, offset);
        const result = await pool.query(
            `SELECT
                u.id,
                u.name,
                u.email,
                u.phone_number AS phone,
                u.institution,
                u.created_at AS "createdAt",
                COALESCE(tm_count.team_count, 0) AS "teamCount",
                COALESCE(hr_count.hackathon_count, 0) AS "hackathonCount"
             FROM users u
             LEFT JOIN (
                SELECT user_id, COUNT(*)::int AS team_count
                FROM team_members GROUP BY user_id
             ) tm_count ON tm_count.user_id = u.id
             LEFT JOIN (
                SELECT tm.user_id, COUNT(DISTINCT hr.hackathon_id)::int AS hackathon_count
                FROM team_members tm
                JOIN hackathon_registrations hr ON hr.team_id = tm.team_id
                GROUP BY tm.user_id
             ) hr_count ON hr_count.user_id = u.id
             WHERE ${where}
             ORDER BY u.created_at DESC
             LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params
        );

        return res.status(200).json({
            pagination: {
                page, limit,
                total: countResult.rows[0].total,
                totalPages: Math.ceil(countResult.rows[0].total / limit)
            },
            participants: result.rows
        });

    } catch (error) {
        console.error('Get participants error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// LIST ALL TEAMS (Admin)
// ----------------------------------------------------------------
async function getAllTeams(req, res) {
    try {
        const { hackathonId } = req.query;
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;

        let where = '1=1';
        const params = [];

        if (hackathonId) {
            params.push(hackathonId);
            where = `EXISTS (
                SELECT 1 FROM hackathon_registrations hr
                WHERE hr.team_id = t.id AND hr.hackathon_id = $${params.length}
            )`;
        }

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total FROM teams t WHERE ${where}`,
            params
        );

        params.push(limit, offset);
        const result = await pool.query(
            `SELECT
                t.id,
                t.name,
                t.description,
                t.created_at AS "createdAt",
                leader.name AS "leaderName",
                leader.email AS "leaderEmail",
                COALESCE(mc.member_count, 0) AS "memberCount",
                COALESCE(hr.hackathon_count, 0) AS "hackathonCount"
             FROM teams t
             JOIN team_members tm_lead ON tm_lead.team_id = t.id AND tm_lead.is_leader = true
             JOIN users leader ON leader.id = tm_lead.user_id
             LEFT JOIN (
                SELECT team_id, COUNT(*)::int AS member_count
                FROM team_members GROUP BY team_id
             ) mc ON mc.team_id = t.id
             LEFT JOIN (
                SELECT team_id, COUNT(*)::int AS hackathon_count
                FROM hackathon_registrations GROUP BY team_id
             ) hr ON hr.team_id = t.id
             WHERE ${where}
             ORDER BY t.created_at DESC
             LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params
        );

        return res.status(200).json({
            pagination: {
                page, limit,
                total: countResult.rows[0].total,
                totalPages: Math.ceil(countResult.rows[0].total / limit)
            },
            teams: result.rows
        });

    } catch (error) {
        console.error('Get all teams error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// LIST ALL ENROLLMENTS (Admin — filterable by hackathon)
// ----------------------------------------------------------------
async function getAllEnrollments(req, res) {
    try {
        const adminId = req.user.id;
        const { hackathonId } = req.query;
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;

        // Admin can only see enrollments for their own hackathons
        let where = `h.created_by_admin_id = $1`;
        const params = [adminId];

        if (hackathonId) {
            params.push(hackathonId);
            where += ` AND hr.hackathon_id = $${params.length}`;
        }

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total
             FROM hackathon_registrations hr
             JOIN hackathons h ON h.id = hr.hackathon_id
             WHERE ${where}`,
            params
        );

        params.push(limit, offset);
        const result = await pool.query(
            `SELECT
                hr.id,
                hr.status,
                hr.enrolled_at AS "enrolledAt",
                h.id AS "hackathonId",
                h.name AS "hackathonName",
                t.id AS "teamId",
                t.name AS "teamName",
                leader.name AS "leaderName",
                leader.email AS "leaderEmail",
                COALESCE(mc.member_count, 0) AS "memberCount"
             FROM hackathon_registrations hr
             JOIN hackathons h ON h.id = hr.hackathon_id
             JOIN teams t ON t.id = hr.team_id
             JOIN team_members tm_lead ON tm_lead.team_id = t.id AND tm_lead.is_leader = true
             JOIN users leader ON leader.id = tm_lead.user_id
             LEFT JOIN (
                SELECT team_id, COUNT(*)::int AS member_count
                FROM team_members GROUP BY team_id
             ) mc ON mc.team_id = t.id
             WHERE ${where}
             ORDER BY hr.enrolled_at DESC
             LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params
        );

        return res.status(200).json({
            pagination: {
                page, limit,
                total: countResult.rows[0].total,
                totalPages: Math.ceil(countResult.rows[0].total / limit)
            },
            enrollments: result.rows
        });

    } catch (error) {
        console.error('Get enrollments error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


export { getDashboardStats, getParticipants, getAllTeams, getAllEnrollments };
