
import pool from '../config/db.js';

// Helper: validate BIGINT IDs from URL params
function isValidId(value) {
    return (
        typeof value === 'string' &&
        /^[1-9]\d{0,18}$/.test(value) &&
        (value.length < 19 || value <= '9223372036854775807')
    );
}

// Default evaluation criteria inserted when a hackathon is created
const DEFAULT_CRITERIA = [
    { name: 'Code Quality',                weight: 25, description: 'Code organization, readability, maintainability and best practices.' },
    { name: 'Security',                    weight: 20, description: 'Common vulnerabilities, unsafe practices, exposed secrets and dependency risks.' },
    { name: 'Efficiency',                  weight: 15, description: 'Time and space complexity, performance considerations.' },
    { name: 'Testing',                     weight: 15, description: 'Existing tests, coverage and test quality.' },
    { name: 'Accessibility',               weight: 10, description: 'Accessibility-related code practices and frontend checks.' },
    { name: 'Problem Statement Alignment', weight: 15, description: 'Relevance to the hackathon problem statement and completeness.' },
];

// Build the public-safe hackathon object returned to clients
function formatHackathon(row) {
    return {
        id: row.id,
        name: row.name,
        shortDescription: row.short_description,
        description: row.description,
        problemStatement: row.problem_statement,
        rules: row.rules,
        eligibility: row.eligibility,
        bannerUrl: row.banner_url,
        organizerInfo: row.organizer_info,
        publishedStatus: row.published_status,
        status: row.status,       // computed from dates
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        registrationStartAt: row.registration_start_at,
        registrationEndAt: row.registration_end_at,
        submissionDeadline: row.submission_deadline,
        minTeamSize: row.min_team_size,
        maxTeamSize: row.max_team_size,
        allowTeamRegistration: row.allow_team_registration,
        allowResubmission: row.allow_resubmission === true,
        createdByAdminId: row.created_by_admin_id,
        createdByAdminName: row.admin_name,
        totalRegistrations: row.total_registrations ?? 0,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

// Computed status expression (reused in multiple queries)
const COMPUTED_STATUS = `
    CASE
        WHEN h.starts_at > NOW() THEN 'upcoming'
        WHEN h.ends_at >= NOW() THEN 'ongoing'
        ELSE 'completed'
    END
`;


// ----------------------------------------------------------------
// CREATE HACKATHON (Admin only)
// ----------------------------------------------------------------
async function createHackathon(req, res) {
    try {
        const adminId = req.user.id;
        const {
            name,
            shortDescription,
            description,
            problemStatement,
            rules,
            eligibility,
            bannerUrl,
            organizerInfo,
            startsAt,
            endsAt,
            registrationStartAt,
            registrationEndAt,
            submissionDeadline,
            minTeamSize = 1,
            maxTeamSize = 5,
            allowTeamRegistration = true,
            allowResubmission = false,
        } = req.body || {};

        if (typeof name !== 'string' || !name.trim() || name.trim().length > 200) {
            return res.status(400).json({ message: 'Valid hackathon name is required (max 200 characters)' });
        }

        if (!startsAt || !endsAt) {
            return res.status(400).json({ message: 'Start date and end date are required' });
        }

        const start = new Date(startsAt);
        const end = new Date(endsAt);

        if (isNaN(start.getTime()) || isNaN(end.getTime())) {
            return res.status(400).json({ message: 'Invalid date format' });
        }

        if (end <= start) {
            return res.status(400).json({ message: 'End date must be after start date' });
        }

        const minSize = parseInt(minTeamSize) || 1;
        const maxSize = parseInt(maxTeamSize) || 5;

        if (minSize < 1 || maxSize < minSize) {
            return res.status(400).json({ message: 'Team size limits are invalid' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const result = await client.query(
                `INSERT INTO hackathons (
                    created_by_admin_id, name, short_description, description,
                    problem_statement, rules, eligibility, banner_url, organizer_info,
                    starts_at, ends_at, registration_start_at, registration_end_at,
                    submission_deadline, min_team_size, max_team_size,
                    allow_team_registration, allow_resubmission, published_status, status
                ) VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9,
                    $10, $11, $12, $13, $14, $15, $16, $17, $18, 'draft',
                    CASE WHEN $10::timestamptz > NOW() THEN 'future'
                         WHEN $11::timestamptz >= NOW() THEN 'ongoing'
                         ELSE 'completed' END
                )
                RETURNING *`,
                [
                    adminId, name.trim(), shortDescription || null, description || null,
                    problemStatement || null, rules || null, eligibility || null,
                    bannerUrl || null, organizerInfo || null,
                    startsAt, endsAt,
                    registrationStartAt || null, registrationEndAt || null,
                    submissionDeadline || null,
                    minSize, maxSize, allowTeamRegistration,
                    allowResubmission === true || allowResubmission === 'true'
                ]
            );

            const hackathon = result.rows[0];

            // Seed default evaluation criteria
            for (let i = 0; i < DEFAULT_CRITERIA.length; i++) {
                const c = DEFAULT_CRITERIA[i];
                await client.query(
                    `INSERT INTO evaluation_criteria
                        (hackathon_id, name, description, weight, max_marks, sort_order)
                     VALUES ($1, $2, $3, $4, 100, $5)`,
                    [hackathon.id, c.name, c.description, c.weight, i]
                );
            }

            await client.query('COMMIT');

            return res.status(201).json({
                message: 'Hackathon created successfully',
                hackathon: formatHackathon({ ...hackathon, admin_name: null, total_registrations: 0 })
            });

        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('Create hackathon error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET ALL HACKATHONS — Public (only published ones)
// ----------------------------------------------------------------
async function getAllHackathons(req, res) {
    try {
        const { status, search } = req.query;
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;

        const computedStatuses = ['upcoming', 'ongoing', 'completed'];
        const publishedStatuses = ['published', 'registration_open', 'registration_closed'];
        if (status && !computedStatuses.includes(status) && !publishedStatuses.includes(status)) {
            return res.status(400).json({ message: 'Invalid status filter' });
        }

        const params = [];
        let where = `h.published_status IN ('published', 'registration_open', 'registration_closed', 'ongoing', 'completed')`;

        if (status) {
            params.push(status);
            if (publishedStatuses.includes(status)) {
                where += ` AND h.published_status = $${params.length}`;
            } else {
                where += ` AND (${COMPUTED_STATUS} = $${params.length} OR h.published_status = $${params.length})`;
            }
        }

        if (search && search.trim()) {
            params.push(`%${search.trim()}%`);
            where += ` AND (h.name ILIKE $${params.length} OR h.short_description ILIKE $${params.length})`;
        }

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total FROM hackathons h WHERE ${where}`,
            params
        );

        params.push(limit, offset);
        const result = await pool.query(
            `SELECT h.*,
                    ${COMPUTED_STATUS} AS status,
                    u.name AS admin_name,
                    COALESCE(r.total_registrations, 0) AS total_registrations
             FROM hackathons h
             JOIN users u ON u.id = h.created_by_admin_id
             LEFT JOIN (
                SELECT hackathon_id, COUNT(*)::int AS total_registrations
                FROM hackathon_registrations
                GROUP BY hackathon_id
             ) r ON r.hackathon_id = h.id
             WHERE ${where}
             ORDER BY h.created_at DESC
             LIMIT $${params.length - 1} OFFSET $${params.length}`,
            params
        );

        return res.status(200).json({
            pagination: {
                page, limit,
                total: countResult.rows[0].total,
                totalPages: Math.ceil(countResult.rows[0].total / limit)
            },
            hackathons: result.rows.map(formatHackathon)
        });

    } catch (error) {
        console.error('Get hackathons error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET HACKATHON BY ID — Public
// ----------------------------------------------------------------
async function getHackathonById(req, res) {
    try {
        const { hackathonId } = req.params;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const result = await pool.query(
            `SELECT h.*,
                    ${COMPUTED_STATUS} AS status,
                    u.name AS admin_name,
                    COALESCE(r.total_registrations, 0) AS total_registrations
             FROM hackathons h
             JOIN users u ON u.id = h.created_by_admin_id
             LEFT JOIN (
                SELECT hackathon_id, COUNT(*)::int AS total_registrations
                FROM hackathon_registrations
                GROUP BY hackathon_id
             ) r ON r.hackathon_id = h.id
             WHERE h.id = $1`,
            [hackathonId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found' });
        }

        return res.status(200).json({ hackathon: formatHackathon(result.rows[0]) });

    } catch (error) {
        console.error('Get hackathon error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET ADMIN'S OWN HACKATHONS
// ----------------------------------------------------------------
async function getMyHackathons(req, res) {
    try {
        const adminId = req.user.id;
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
        const offset = (page - 1) * limit;

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total FROM hackathons WHERE created_by_admin_id = $1`,
            [adminId]
        );

        const result = await pool.query(
            `SELECT h.*,
                    ${COMPUTED_STATUS} AS status,
                    u.name AS admin_name,
                    COALESCE(r.total_registrations, 0) AS total_registrations
             FROM hackathons h
             JOIN users u ON u.id = h.created_by_admin_id
             LEFT JOIN (
                SELECT hackathon_id, COUNT(*)::int AS total_registrations
                FROM hackathon_registrations
                GROUP BY hackathon_id
             ) r ON r.hackathon_id = h.id
             WHERE h.created_by_admin_id = $1
             ORDER BY h.created_at DESC
             LIMIT $2 OFFSET $3`,
            [adminId, limit, offset]
        );

        return res.status(200).json({
            pagination: {
                page, limit,
                total: countResult.rows[0].total,
                totalPages: Math.ceil(countResult.rows[0].total / limit)
            },
            hackathons: result.rows.map(formatHackathon)
        });

    } catch (error) {
        console.error('Get my hackathons error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// EDIT HACKATHON (Admin, owner only)
// ----------------------------------------------------------------
async function editHackathon(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        // Verify ownership
        const ownerCheck = await pool.query(
            `SELECT id FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found or you do not own it' });
        }

        const {
            name, shortDescription, description, problemStatement,
            rules, eligibility, bannerUrl, organizerInfo,
            startsAt, endsAt, registrationStartAt, registrationEndAt,
            submissionDeadline, minTeamSize, maxTeamSize, allowTeamRegistration, allowResubmission
        } = req.body || {};

        if (name !== undefined && (typeof name !== 'string' || !name.trim())) {
            return res.status(400).json({ message: 'Hackathon name cannot be empty' });
        }

        if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
            return res.status(400).json({ message: 'End date must be after start date' });
        }

        const result = await pool.query(
            `UPDATE hackathons SET
                name = COALESCE($1, name),
                short_description = COALESCE($2, short_description),
                description = COALESCE($3, description),
                problem_statement = COALESCE($4, problem_statement),
                rules = COALESCE($5, rules),
                eligibility = COALESCE($6, eligibility),
                banner_url = COALESCE($7, banner_url),
                organizer_info = COALESCE($8, organizer_info),
                starts_at = COALESCE($9, starts_at),
                ends_at = COALESCE($10, ends_at),
                registration_start_at = COALESCE($11, registration_start_at),
                registration_end_at = COALESCE($12, registration_end_at),
                submission_deadline = COALESCE($13, submission_deadline),
                min_team_size = COALESCE($14, min_team_size),
                max_team_size = COALESCE($15, max_team_size),
                allow_team_registration = COALESCE($16, allow_team_registration),
                allow_resubmission = COALESCE($17, allow_resubmission),
                updated_at = NOW()
             WHERE id = $18 AND created_by_admin_id = $19
             RETURNING *`,
            [
                name?.trim() || null, shortDescription || null, description || null,
                problemStatement || null, rules || null, eligibility || null,
                bannerUrl || null, organizerInfo || null,
                startsAt || null, endsAt || null,
                registrationStartAt || null, registrationEndAt || null,
                submissionDeadline || null,
                minTeamSize ? parseInt(minTeamSize) : null,
                maxTeamSize ? parseInt(maxTeamSize) : null,
                allowTeamRegistration !== undefined ? allowTeamRegistration : null,
                allowResubmission !== undefined ? (allowResubmission === true || allowResubmission === 'true') : null,
                hackathonId, adminId
            ]
        );

        return res.status(200).json({
            message: 'Hackathon updated successfully',
            hackathon: formatHackathon({ ...result.rows[0], admin_name: null, total_registrations: 0 })
        });

    } catch (error) {
        console.error('Edit hackathon error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// PUBLISH / UNPUBLISH (Admin, owner only)
// ----------------------------------------------------------------
async function updatePublishedStatus(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;
        const { publishedStatus } = req.body || {};

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const allowedStatuses = [
            'draft', 'published', 'registration_open',
            'registration_closed', 'ongoing', 'completed'
        ];

        if (!allowedStatuses.includes(publishedStatus)) {
            return res.status(400).json({
                message: 'Invalid status',
                allowedStatuses
            });
        }

        const result = await pool.query(
            `UPDATE hackathons
             SET published_status = $1, updated_at = NOW()
             WHERE id = $2 AND created_by_admin_id = $3
             RETURNING id, name, published_status`,
            [publishedStatus, hackathonId, adminId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found or you do not own it' });
        }

        return res.status(200).json({
            message: `Hackathon status updated to "${publishedStatus}"`,
            hackathon: result.rows[0]
        });

    } catch (error) {
        console.error('Publish hackathon error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// DELETE HACKATHON (Admin, owner only — only drafts with no registrations)
// ----------------------------------------------------------------
async function deleteHackathon(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        // Check ownership and that no teams have registered
        const checkResult = await pool.query(
            `SELECT h.id, h.published_status,
                    COUNT(r.id)::int AS registration_count
             FROM hackathons h
             LEFT JOIN hackathon_registrations r ON r.hackathon_id = h.id
             WHERE h.id = $1 AND h.created_by_admin_id = $2
             GROUP BY h.id`,
            [hackathonId, adminId]
        );

        if (checkResult.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found or you do not own it' });
        }

        const hackathon = checkResult.rows[0];

        if (hackathon.registration_count > 0) {
            return res.status(409).json({
                message: 'Cannot delete a hackathon that already has registered teams'
            });
        }

        await pool.query(`DELETE FROM hackathons WHERE id = $1`, [hackathonId]);

        return res.status(200).json({ message: 'Hackathon deleted successfully' });

    } catch (error) {
        console.error('Delete hackathon error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET HACKATHON REGISTRATIONS (Admin, owner only)
// ----------------------------------------------------------------
async function getHackathonRegistrations(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const ownerCheck = await pool.query(
            `SELECT id, name FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found or you do not own it' });
        }

        const result = await pool.query(
            `SELECT
                r.id AS "registrationId",
                r.status AS "registrationStatus",
                r.enrolled_at AS "enrolledAt",
                t.id AS "teamId",
                t.name AS "teamName",
                t.description AS "teamDescription",
                leader.name AS "leaderName",
                leader.email AS "leaderEmail",
                COALESCE(members.member_list, '[]'::json) AS members,
                COALESCE(members.member_count, 0) AS "memberCount"
             FROM hackathon_registrations r
             JOIN teams t ON t.id = r.team_id
             JOIN team_members tm_lead ON tm_lead.team_id = t.id AND tm_lead.is_leader = true
             JOIN users leader ON leader.id = tm_lead.user_id
             LEFT JOIN LATERAL (
                SELECT
                    COUNT(*)::int AS member_count,
                    json_agg(json_build_object(
                        'id', u.id,
                        'name', u.name,
                        'email', u.email,
                        'isLeader', tm.is_leader
                    ) ORDER BY tm.joined_at) AS member_list
                FROM team_members tm
                JOIN users u ON u.id = tm.user_id
                WHERE tm.team_id = t.id
             ) members ON TRUE
             WHERE r.hackathon_id = $1
             ORDER BY r.enrolled_at DESC`,
            [hackathonId]
        );

        return res.status(200).json({
            hackathon: ownerCheck.rows[0],
            registrations: result.rows
        });

    } catch (error) {
        console.error('Get registrations error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


export {
    createHackathon,
    getAllHackathons,
    getHackathonById,
    getMyHackathons,
    editHackathon,
    updatePublishedStatus,
    deleteHackathon,
    getHackathonRegistrations
};
