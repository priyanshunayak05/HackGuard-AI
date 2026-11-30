
import pool from '../config/db.js';
import crypto from 'node:crypto';

// Validate BIGINT IDs
function isValidId(value) {
    return (
        typeof value === 'string' &&
        /^[1-9]\d{0,18}$/.test(value) &&
        (value.length < 19 || value <= '9223372036854775807')
    );
}

// Hash a token before storing (never store raw tokens)
function hashToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

// Format team member list consistently
function formatMember(row) {
    return {
        id: row.user_id || row.id,
        name: row.name,
        email: row.email,
        institution: row.institution,
        isLeader: row.is_leader,
        joinedAt: row.joined_at
    };
}


// ----------------------------------------------------------------
// CREATE TEAM (Candidate only — becomes team leader automatically)
// ----------------------------------------------------------------
async function createTeam(req, res) {
    try {
        const userId = req.user.id;
        const { name, description, logoUrl, hackathonId } = req.body || {};

        if (typeof name !== 'string' || !name.trim() || name.trim().length > 150) {
            return res.status(400).json({ message: 'Valid team name is required (max 150 characters)' });
        }

        const cleanHackathonId = hackathonId && isValidId(String(hackathonId)) ? String(hackathonId) : null;

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Create the team
            const teamResult = await client.query(
                `INSERT INTO teams (name, description, logo_url, hackathon_id, created_by_user_id)
                 VALUES ($1, $2, $3, $4, $5)
                 RETURNING *`,
                [name.trim(), description || null, logoUrl || null, cleanHackathonId, userId]
            );

            const team = teamResult.rows[0];

            // Add creator as leader
            await client.query(
                `INSERT INTO team_members (team_id, user_id, is_leader)
                 VALUES ($1, $2, true)`,
                [team.id, userId]
            );

            await client.query('COMMIT');

            return res.status(201).json({
                message: 'Team created successfully. You are the team leader.',
                team: {
                    id: team.id,
                    name: team.name,
                    description: team.description,
                    logoUrl: team.logo_url,
                    createdAt: team.created_at
                }
            });

        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('Create team error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET MY TEAMS (Candidate — teams they belong to)
// ----------------------------------------------------------------
async function getMyTeams(req, res) {
    try {
        const userId = req.user.id;

        // Get basic team list
        const result = await pool.query(
            `SELECT
                t.id,
                t.name,
                t.description,
                t.logo_url AS "logoUrl",
                t.hackathon_id AS "targetHackathonId",
                th.name AS "targetHackathonName",
                t.created_at AS "createdAt",
                tm.is_leader AS "isLeader",
                tm.joined_at AS "joinedAt"
             FROM teams t
             JOIN team_members tm ON tm.team_id = t.id AND tm.user_id = $1
             LEFT JOIN hackathons th ON th.id = t.hackathon_id
             ORDER BY tm.joined_at DESC`,
            [userId]
        );

        const teams = result.rows;

        // For each team, fetch members, pending invitations (leader only), and enrollments
        const enriched = await Promise.all(teams.map(async (team) => {
            const membersResult = await pool.query(
                `SELECT tm.user_id, u.name, u.email, tm.is_leader
                 FROM team_members tm
                 JOIN users u ON u.id = tm.user_id
                 WHERE tm.team_id = $1
                 ORDER BY tm.is_leader DESC, tm.joined_at ASC`,
                [team.id]
            );

            let pending_invitations = [];
            let join_requests = [];
            if (team.isLeader) {
                const invResult = await pool.query(
                    `SELECT id, invitee_email, status, expires_at
                     FROM team_invitations
                     WHERE team_id = $1 AND status = 'pending'
                     ORDER BY created_at DESC`,
                    [team.id]
                );
                pending_invitations = invResult.rows;

                const reqResult = await pool.query(
                    `SELECT tjr.id, tjr.user_id, tjr.message, tjr.created_at,
                            u.name AS user_name, u.email AS user_email, u.institution AS user_institution
                     FROM team_join_requests tjr
                     JOIN users u ON u.id = tjr.user_id
                     WHERE tjr.team_id = $1 AND tjr.status = 'pending'
                     ORDER BY tjr.created_at DESC`,
                    [team.id]
                );
                join_requests = reqResult.rows;
            }

            const enrollResult = await pool.query(
                `SELECT hr.id, hr.status, hr.enrolled_at,
                        h.id AS hackathon_id, h.name AS hackathon_name,
                        h.published_status, h.starts_at, h.ends_at
                 FROM hackathon_registrations hr
                 JOIN hackathons h ON h.id = hr.hackathon_id
                 WHERE hr.team_id = $1
                 ORDER BY hr.enrolled_at DESC`,
                [team.id]
            );

            return {
                id: team.id,
                name: team.name,
                description: team.description,
                logoUrl: team.logoUrl,
                targetHackathonId: team.targetHackathonId,
                targetHackathonName: team.targetHackathonName,
                createdAt: team.createdAt,
                my_role: team.isLeader ? 'leader' : 'member',
                members: membersResult.rows.map((m) => ({
                    user_id: m.user_id,
                    name: m.name,
                    email: m.email,
                    role: m.is_leader ? 'leader' : 'member',
                })),
                pending_invitations,
                join_requests,
                enrollments: enrollResult.rows,
            };
        }));

        return res.status(200).json({ teams: enriched });

    } catch (error) {
        console.error('Get my teams error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET TEAM DETAILS (must be a member)
// ----------------------------------------------------------------
async function getTeamById(req, res) {
    try {
        const { teamId } = req.params;
        const userId = req.user.id;

        if (!isValidId(teamId)) {
            return res.status(400).json({ message: 'Invalid team ID' });
        }

        // Check membership
        const memberCheck = await pool.query(
            `SELECT tm.is_leader FROM team_members tm WHERE tm.team_id = $1 AND tm.user_id = $2`,
            [teamId, userId]
        );

        // Admins can also view — check role
        const isAdmin = req.user.role === 'admin';

        if (memberCheck.rows.length === 0 && !isAdmin) {
            return res.status(403).json({ message: 'You are not a member of this team' });
        }

        const teamResult = await pool.query(
            `SELECT t.*, u.name AS creator_name FROM teams t
             JOIN users u ON u.id = t.created_by_user_id
             WHERE t.id = $1`,
            [teamId]
        );

        if (teamResult.rows.length === 0) {
            return res.status(404).json({ message: 'Team not found' });
        }

        const team = teamResult.rows[0];

        // Get all members
        const membersResult = await pool.query(
            `SELECT tm.user_id, u.name, u.email, u.institution, tm.is_leader, tm.joined_at
             FROM team_members tm
             JOIN users u ON u.id = tm.user_id
             WHERE tm.team_id = $1
             ORDER BY tm.is_leader DESC, tm.joined_at ASC`,
            [teamId]
        );

        // Get pending invitations (leaders see these)
        let invitations = [];
        if (memberCheck.rows[0]?.is_leader || isAdmin) {
            const invResult = await pool.query(
                `SELECT id, invitee_email AS email, status, expires_at AS "expiresAt", created_at AS "createdAt"
                 FROM team_invitations
                 WHERE team_id = $1
                 ORDER BY created_at DESC`,
                [teamId]
            );
            invitations = invResult.rows;
        }

        // Get hackathon enrollments for this team
        const enrollmentsResult = await pool.query(
            `SELECT hr.id, hr.status, hr.enrolled_at AS "enrolledAt",
                    h.id AS "hackathonId", h.name AS "hackathonName",
                    h.published_status AS "hackathonStatus",
                    h.starts_at AS "startsAt", h.ends_at AS "endsAt"
             FROM hackathon_registrations hr
             JOIN hackathons h ON h.id = hr.hackathon_id
             WHERE hr.team_id = $1
             ORDER BY hr.enrolled_at DESC`,
            [teamId]
        );

        return res.status(200).json({
            team: {
                id: team.id,
                name: team.name,
                description: team.description,
                logoUrl: team.logo_url,
                createdByName: team.creator_name,
                createdAt: team.created_at,
                members: membersResult.rows.map(formatMember),
                invitations,
                enrollments: enrollmentsResult.rows
            }
        });

    } catch (error) {
        console.error('Get team error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// INVITE MEMBER BY EMAIL (Leader only)
// ----------------------------------------------------------------
async function inviteMember(req, res) {
    try {
        const { teamId } = req.params;
        const leaderId = req.user.id;
        const { email } = req.body || {};

        if (!isValidId(teamId)) {
            return res.status(400).json({ message: 'Invalid team ID' });
        }

        if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            return res.status(400).json({ message: 'Valid email address is required' });
        }

        const cleanEmail = email.trim().toLowerCase();

        // Verify caller is the leader
        const leaderCheck = await pool.query(
            `SELECT tm.id FROM team_members tm WHERE tm.team_id = $1 AND tm.user_id = $2 AND tm.is_leader = true`,
            [teamId, leaderId]
        );

        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Only the team leader can send invitations' });
        }

        // Get team details (name + max size for enrolled hackathons)
        const teamResult = await pool.query(
            `SELECT t.name,
                    COUNT(tm.id)::int AS current_member_count
             FROM teams t
             JOIN team_members tm ON tm.team_id = t.id
             WHERE t.id = $1
             GROUP BY t.id`,
            [teamId]
        );

        if (teamResult.rows.length === 0) {
            return res.status(404).json({ message: 'Team not found' });
        }

        // Check if the invitee is already a member
        const alreadyMember = await pool.query(
            `SELECT tm.id FROM team_members tm
             JOIN users u ON u.id = tm.user_id
             WHERE tm.team_id = $1 AND LOWER(u.email) = $2`,
            [teamId, cleanEmail]
        );

        if (alreadyMember.rows.length > 0) {
            return res.status(409).json({ message: 'This user is already a team member' });
        }

        // Check for existing pending invitation to same email
        const existingInvite = await pool.query(
            `SELECT id FROM team_invitations
             WHERE team_id = $1 AND LOWER(invitee_email) = $2 AND status = 'pending' AND expires_at > NOW()`,
            [teamId, cleanEmail]
        );

        if (existingInvite.rows.length > 0) {
            return res.status(409).json({ message: 'A pending invitation already exists for this email' });
        }

        // Check if the invited user has an account
        const userResult = await pool.query(
            `SELECT id FROM users WHERE LOWER(email) = $1 AND role = 'candidate'`,
            [cleanEmail]
        );

        const inviteeUserId = userResult.rows[0]?.id || null;

        // Generate a secure invitation token
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashToken(rawToken);

        await pool.query(
            `INSERT INTO team_invitations
                (team_id, invited_by_user_id, invitee_email, invitee_user_id, token, status)
             VALUES ($1, $2, $3, $4, $5, 'pending')`,
            [teamId, leaderId, cleanEmail, inviteeUserId, tokenHash]
        );

        // In development, log the invitation link since we have no email service
        const inviteLink = `http://localhost:5173/invitations/accept?token=${rawToken}`;
        console.log(`[DEV] Invitation link for ${cleanEmail}: ${inviteLink}`);

        return res.status(201).json({
            message: `Invitation sent to ${cleanEmail}`,
            // Return the raw token in dev mode so it can be used directly
            devInviteLink: process.env.NODE_ENV !== 'production' ? inviteLink : undefined,
            devToken: process.env.NODE_ENV !== 'production' ? rawToken : undefined
        });

    } catch (error) {
        console.error('Invite member error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// CANCEL INVITATION (Leader only)
// ----------------------------------------------------------------
async function cancelInvitation(req, res) {
    try {
        const { teamId, inviteId } = req.params;
        const leaderId = req.user.id;

        if (!isValidId(teamId) || !isValidId(inviteId)) {
            return res.status(400).json({ message: 'Invalid IDs' });
        }

        const leaderCheck = await pool.query(
            `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
            [teamId, leaderId]
        );

        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Only the team leader can cancel invitations' });
        }

        const result = await pool.query(
            `UPDATE team_invitations
             SET status = 'cancelled', responded_at = NOW()
             WHERE id = $1 AND team_id = $2 AND status = 'pending'
             RETURNING id`,
            [inviteId, teamId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Invitation not found or already responded' });
        }

        return res.status(200).json({ message: 'Invitation cancelled' });

    } catch (error) {
        console.error('Cancel invitation error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// GET MY PENDING INVITATIONS (Candidate)
// ----------------------------------------------------------------
async function getMyInvitations(req, res) {
    try {
        const userId = req.user.id;

        // Get user's email
        const userResult = await pool.query(
            `SELECT email FROM users WHERE id = $1`,
            [userId]
        );

        const userEmail = userResult.rows[0]?.email;
        if (!userEmail) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Mark expired invitations
        await pool.query(
            `UPDATE team_invitations
             SET status = 'expired'
             WHERE LOWER(invitee_email) = LOWER($1) AND status = 'pending' AND expires_at < NOW()`,
            [userEmail]
        );

        const result = await pool.query(
            `SELECT
                ti.id,
                ti.status,
                ti.expires_at AS "expiresAt",
                ti.created_at AS "createdAt",
                t.id AS "teamId",
                t.name AS "teamName",
                t.description AS "teamDescription",
                inviter.name AS "invitedByName",
                inviter.email AS "invitedByEmail",
                COALESCE(mc.member_count, 0) AS "currentMemberCount"
             FROM team_invitations ti
             JOIN teams t ON t.id = ti.team_id
             JOIN users inviter ON inviter.id = ti.invited_by_user_id
             LEFT JOIN (
                SELECT team_id, COUNT(*)::int AS member_count
                FROM team_members GROUP BY team_id
             ) mc ON mc.team_id = t.id
             WHERE LOWER(ti.invitee_email) = LOWER($1)
             ORDER BY ti.created_at DESC`,
            [userEmail]
        );

        return res.status(200).json({ invitations: result.rows });

    } catch (error) {
        console.error('Get invitations error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// ACCEPT INVITATION (by token)
// ----------------------------------------------------------------
async function acceptInvitation(req, res) {
    try {
        const { token } = req.params;
        const userId = req.user.id;

        if (!token || token.length < 10) {
            return res.status(400).json({ message: 'Invalid invitation token' });
        }

        const tokenHash = hashToken(token);

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Find and lock the invitation
            const inviteResult = await client.query(
                `SELECT ti.*, t.name AS team_name
                 FROM team_invitations ti
                 JOIN teams t ON t.id = ti.team_id
                 WHERE ti.token = $1
                 FOR UPDATE`,
                [tokenHash]
            );

            if (inviteResult.rows.length === 0) {
                throw { status: 404, message: 'Invitation not found' };
            }

            const invite = inviteResult.rows[0];

            if (invite.status !== 'pending') {
                throw { status: 409, message: `Invitation is already ${invite.status}` };
            }

            if (new Date(invite.expires_at) < new Date()) {
                await client.query(
                    `UPDATE team_invitations SET status = 'expired' WHERE id = $1`,
                    [invite.id]
                );
                await client.query('COMMIT');
                return res.status(410).json({ message: 'This invitation has expired' });
            }

            // Verify email matches
            const userResult = await client.query(
                `SELECT email FROM users WHERE id = $1`,
                [userId]
            );
            const userEmail = userResult.rows[0]?.email;

            if (!userEmail || userEmail.toLowerCase() !== invite.invitee_email.toLowerCase()) {
                throw { status: 403, message: 'This invitation was sent to a different email address' };
            }

            // Check not already a member
            const alreadyMember = await client.query(
                `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2`,
                [invite.team_id, userId]
            );

            if (alreadyMember.rows.length > 0) {
                throw { status: 409, message: 'You are already a member of this team' };
            }

            // Add user to team
            await client.query(
                `INSERT INTO team_members (team_id, user_id, is_leader) VALUES ($1, $2, false)`,
                [invite.team_id, userId]
            );

            // Update invitation status
            await client.query(
                `UPDATE team_invitations
                 SET status = 'accepted', invitee_user_id = $1, responded_at = NOW()
                 WHERE id = $2`,
                [userId, invite.id]
            );

            await client.query('COMMIT');

            return res.status(200).json({
                message: `You have joined team "${invite.team_name}"`,
                teamId: invite.team_id,
                teamName: invite.team_name
            });

        } catch (err) {
            await client.query('ROLLBACK');
            if (err.status) {
                return res.status(err.status).json({ message: err.message });
            }
            throw err;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('Accept invitation error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// REJECT INVITATION (by token)
// ----------------------------------------------------------------
async function rejectInvitation(req, res) {
    try {
        const { token } = req.params;
        const userId = req.user.id;

        const tokenHash = hashToken(token);

        // Find invitation
        const inviteResult = await pool.query(
            `SELECT ti.* FROM team_invitations ti
             JOIN users u ON LOWER(u.email) = LOWER(ti.invitee_email) AND u.id = $1
             WHERE ti.token = $2 AND ti.status = 'pending'`,
            [userId, tokenHash]
        );

        if (inviteResult.rows.length === 0) {
            return res.status(404).json({ message: 'Invitation not found or already responded' });
        }

        await pool.query(
            `UPDATE team_invitations
             SET status = 'rejected', responded_at = NOW()
             WHERE id = $1`,
            [inviteResult.rows[0].id]
        );

        return res.status(200).json({ message: 'Invitation rejected' });

    } catch (error) {
        console.error('Reject invitation error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// ENROLL TEAM IN HACKATHON (Leader only)
// ----------------------------------------------------------------
async function enrollTeam(req, res) {
    try {
        const { teamId, hackathonId } = req.params;
        const leaderId = req.user.id;

        if (!isValidId(teamId) || !isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid team or hackathon ID' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Verify the caller is the team leader
            const leaderCheck = await client.query(
                `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
                [teamId, leaderId]
            );

            if (leaderCheck.rows.length === 0) {
                throw { status: 403, message: 'Only the team leader can enroll the team in a hackathon' };
            }

            // Get hackathon details and lock it
            const hackathonResult = await client.query(
                `SELECT id, name, published_status, min_team_size, max_team_size,
                        registration_start_at, registration_end_at
                 FROM hackathons WHERE id = $1 FOR SHARE`,
                [hackathonId]
            );

            if (hackathonResult.rows.length === 0) {
                throw { status: 404, message: 'Hackathon not found' };
            }

            const hackathon = hackathonResult.rows[0];

            // Check registration is open
            if (hackathon.published_status !== 'registration_open') {
                throw {
                    status: 409,
                    message: `Registration is not open for this hackathon (current status: ${hackathon.published_status})`
                };
            }

            // Check registration dates if set
            const now = new Date();
            if (hackathon.registration_start_at && now < new Date(hackathon.registration_start_at)) {
                throw { status: 409, message: 'Registration has not started yet' };
            }
            if (hackathon.registration_end_at && now > new Date(hackathon.registration_end_at)) {
                throw { status: 409, message: 'Registration deadline has passed' };
            }

            // Get current team member count
            const memberCountResult = await client.query(
                `SELECT COUNT(*)::int AS count FROM team_members WHERE team_id = $1`,
                [teamId]
            );

            const memberCount = memberCountResult.rows[0].count;

            if (memberCount < hackathon.min_team_size) {
                throw {
                    status: 409,
                    message: `Your team needs at least ${hackathon.min_team_size} members to enroll. Currently: ${memberCount}`
                };
            }

            if (memberCount > hackathon.max_team_size) {
                throw {
                    status: 409,
                    message: `Your team has ${memberCount} members but this hackathon allows max ${hackathon.max_team_size}`
                };
            }

            // Check no member is already enrolled in this hackathon with another team
            const conflictResult = await client.query(
                `SELECT u.name AS conflicting_user
                 FROM team_members tm
                 JOIN users u ON u.id = tm.user_id
                 JOIN hackathon_registrations hr ON hr.team_id != $1 AND hr.hackathon_id = $2
                 JOIN team_members tm2 ON tm2.team_id = hr.team_id AND tm2.user_id = tm.user_id
                 WHERE tm.team_id = $1
                 LIMIT 1`,
                [teamId, hackathonId]
            );

            if (conflictResult.rows.length > 0) {
                throw {
                    status: 409,
                    message: `Team member "${conflictResult.rows[0].conflicting_user}" is already enrolled in this hackathon with another team`
                };
            }

            // Create the registration
            const result = await client.query(
                `INSERT INTO hackathon_registrations
                    (hackathon_id, team_id, enrolled_by_user_id, status)
                 VALUES ($1, $2, $3, 'registered')
                 RETURNING id, enrolled_at AS "enrolledAt"`,
                [hackathonId, teamId, leaderId]
            );

            await client.query('COMMIT');

            return res.status(201).json({
                message: `Team successfully enrolled in "${hackathon.name}"`,
                registration: result.rows[0]
            });

        } catch (err) {
            await client.query('ROLLBACK');
            if (err.status) {
                return res.status(err.status).json({ message: err.message });
            }
            if (err.code === '23505') {
                return res.status(409).json({ message: 'Your team is already enrolled in this hackathon' });
            }
            throw err;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('Enroll team error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// REMOVE MEMBER (Leader only — cannot remove themselves)
// ----------------------------------------------------------------
async function removeMember(req, res) {
    try {
        const { teamId, userId: targetUserId } = req.params;
        const leaderId = req.user.id;

        if (!isValidId(teamId) || !isValidId(targetUserId)) {
            return res.status(400).json({ message: 'Invalid IDs' });
        }

        if (targetUserId === String(leaderId)) {
            return res.status(400).json({ message: 'The team leader cannot remove themselves' });
        }

        const leaderCheck = await pool.query(
            `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
            [teamId, leaderId]
        );

        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Only the team leader can remove members' });
        }

        const result = await pool.query(
            `DELETE FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = false
             RETURNING id`,
            [teamId, targetUserId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Member not found in team' });
        }

        return res.status(200).json({ message: 'Member removed successfully' });

    } catch (error) {
        console.error('Remove member error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}



// ----------------------------------------------------------------
// ACCEPT INVITATION BY ID (for logged-in users — no raw token needed)
// ----------------------------------------------------------------
async function acceptInvitationById(req, res) {
    try {
        const { inviteId } = req.params;
        const userId = req.user.id;

        if (!isValidId(inviteId)) {
            return res.status(400).json({ message: 'Invalid invitation ID' });
        }

        // Get the user's email to verify ownership
        const userResult = await pool.query(`SELECT email FROM users WHERE id = $1`, [userId]);
        const userEmail = userResult.rows[0]?.email;
        if (!userEmail) return res.status(404).json({ message: 'User not found' });

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const inviteResult = await client.query(
                `SELECT ti.*, t.name AS team_name
                 FROM team_invitations ti
                 JOIN teams t ON t.id = ti.team_id
                 WHERE ti.id = $1 AND LOWER(ti.invitee_email) = LOWER($2)
                 FOR UPDATE`,
                [inviteId, userEmail]
            );

            if (inviteResult.rows.length === 0) {
                throw { status: 404, message: 'Invitation not found' };
            }

            const invite = inviteResult.rows[0];

            if (invite.status !== 'pending') {
                throw { status: 409, message: `Invitation is already ${invite.status}` };
            }

            if (new Date(invite.expires_at) < new Date()) {
                await client.query(`UPDATE team_invitations SET status = 'expired' WHERE id = $1`, [invite.id]);
                await client.query('COMMIT');
                return res.status(410).json({ message: 'Invitation has expired' });
            }

            // Check not already a member
            const already = await client.query(
                `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2`,
                [invite.team_id, userId]
            );
            if (already.rows.length > 0) {
                throw { status: 409, message: 'You are already a member of this team' };
            }

            await client.query(
                `INSERT INTO team_members (team_id, user_id, is_leader) VALUES ($1, $2, false)`,
                [invite.team_id, userId]
            );

            await client.query(
                `UPDATE team_invitations SET status = 'accepted', invitee_user_id = $1, responded_at = NOW() WHERE id = $2`,
                [userId, invite.id]
            );

            await client.query('COMMIT');
            return res.status(200).json({ message: `You joined team "${invite.team_name}"` });

        } catch (err) {
            await client.query('ROLLBACK');
            if (err.status) return res.status(err.status).json({ message: err.message });
            throw err;
        } finally {
            client.release();
        }

    } catch (error) {
        console.error('Accept by ID error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// REJECT INVITATION BY ID (for logged-in users)
// ----------------------------------------------------------------
async function rejectInvitationById(req, res) {
    try {
        const { inviteId } = req.params;
        const userId = req.user.id;

        if (!isValidId(inviteId)) {
            return res.status(400).json({ message: 'Invalid invitation ID' });
        }

        const userResult = await pool.query(`SELECT email FROM users WHERE id = $1`, [userId]);
        const userEmail = userResult.rows[0]?.email;
        if (!userEmail) return res.status(404).json({ message: 'User not found' });

        const result = await pool.query(
            `UPDATE team_invitations
             SET status = 'rejected', responded_at = NOW()
             WHERE id = $1 AND LOWER(invitee_email) = LOWER($2) AND status = 'pending'
             RETURNING id`,
            [inviteId, userEmail]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Invitation not found or already responded' });
        }

        return res.status(200).json({ message: 'Invitation rejected' });

    } catch (error) {
        console.error('Reject by ID error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// BROWSE / SEARCH AVAILABLE TEAMS (Optionally filtered by hackathonId)
// ----------------------------------------------------------------
async function browseTeams(req, res) {
    try {
        const userId = req.user?.id || null;
        const { search, hackathonId } = req.query;

        const conditions = ['1=1'];
        const params = [];

        if (search && search.trim()) {
            params.push(`%${search.trim()}%`);
            conditions.push(`(t.name ILIKE $${params.length} OR COALESCE(t.description, '') ILIKE $${params.length})`);
        }

        if (hackathonId && isValidId(String(hackathonId))) {
            params.push(String(hackathonId));
            conditions.push(`(t.hackathon_id = $${params.length} OR EXISTS (
                SELECT 1 FROM hackathon_registrations hr_f
                WHERE hr_f.team_id = t.id AND hr_f.hackathon_id = $${params.length} AND hr_f.status = 'registered'
            ))`);
        }

        const userIdx = params.length + 1;
        params.push(userId);

        const result = await pool.query(
            `SELECT
                t.id,
                t.name,
                t.description,
                t.hackathon_id AS "targetHackathonId",
                th.name AS "targetHackathonName",
                t.created_at AS "createdAt",
                leader.name AS "leaderName",
                leader.institution AS "leaderInstitution",
                COALESCE(mc.member_count, 0) AS "memberCount",
                COALESCE(
                    (SELECT json_agg(json_build_object('hackathonId', h.id, 'hackathonName', h.name, 'maxTeamSize', h.max_team_size))
                     FROM hackathon_registrations hr
                     JOIN hackathons h ON h.id = hr.hackathon_id
                     WHERE hr.team_id = t.id AND hr.status = 'registered'),
                    '[]'::json
                ) AS "enrolledHackathons",
                EXISTS(SELECT 1 FROM team_members tm_me WHERE tm_me.team_id = t.id AND tm_me.user_id = $${userIdx}) AS "isMember",
                (SELECT status FROM team_join_requests tjr WHERE tjr.team_id = t.id AND tjr.user_id = $${userIdx}) AS "myRequestStatus"
             FROM teams t
             LEFT JOIN hackathons th ON th.id = t.hackathon_id
             JOIN team_members tm_lead ON tm_lead.team_id = t.id AND tm_lead.is_leader = true
             JOIN users leader ON leader.id = tm_lead.user_id
             LEFT JOIN (
                SELECT team_id, COUNT(*)::int AS member_count
                FROM team_members GROUP BY team_id
             ) mc ON mc.team_id = t.id
             WHERE ${conditions.join(' AND ')}
             ORDER BY t.created_at DESC
             LIMIT 50`,
            params
        );

        return res.status(200).json({ teams: result.rows });
    } catch (error) {
        console.error('Browse teams error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// REQUEST TO JOIN A TEAM (Candidate)
// ----------------------------------------------------------------
async function requestToJoinTeam(req, res) {
    try {
        const { teamId } = req.params;
        const userId = req.user.id;
        const { message } = req.body || {};

        if (!isValidId(teamId)) {
            return res.status(400).json({ message: 'Invalid team ID' });
        }

        const teamCheck = await pool.query(`SELECT id, name FROM teams WHERE id = $1`, [teamId]);
        if (teamCheck.rows.length === 0) {
            return res.status(404).json({ message: 'Team not found' });
        }

        const memberCheck = await pool.query(
            `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2`,
            [teamId, userId]
        );
        if (memberCheck.rows.length > 0) {
            return res.status(409).json({ message: 'You are already a member of this team' });
        }

        await pool.query(
            `INSERT INTO team_join_requests (team_id, user_id, message, status, created_at)
             VALUES ($1, $2, $3, 'pending', NOW())
             ON CONFLICT (team_id, user_id) DO UPDATE SET
                message = EXCLUDED.message,
                status = 'pending',
                created_at = NOW(),
                responded_at = NULL`,
            [teamId, userId, typeof message === 'string' ? message.trim() : null]
        );

        return res.status(201).json({ message: `Join request sent to "${teamCheck.rows[0].name}"` });
    } catch (error) {
        console.error('Request join error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// RESPOND TO JOIN REQUEST (Team Leader only: accept / reject)
// ----------------------------------------------------------------
async function respondToJoinRequest(req, res) {
    try {
        const { teamId, requestId } = req.params;
        const leaderId = req.user.id;
        const { action } = req.body || {};

        if (!isValidId(teamId) || !isValidId(requestId)) {
            return res.status(400).json({ message: 'Invalid IDs' });
        }
        if (!['accept', 'reject'].includes(action)) {
            return res.status(400).json({ message: 'Action must be accept or reject' });
        }

        const leaderCheck = await pool.query(
            `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
            [teamId, leaderId]
        );
        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Only the team leader can respond to join requests' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            const reqRes = await client.query(
                `SELECT * FROM team_join_requests WHERE id = $1 AND team_id = $2 AND status = 'pending' FOR UPDATE`,
                [requestId, teamId]
            );
            if (reqRes.rows.length === 0) {
                throw { status: 404, message: 'Join request not found or already handled' };
            }

            const joinReq = reqRes.rows[0];
            const nextStatus = action === 'accept' ? 'accepted' : 'rejected';

            await client.query(
                `UPDATE team_join_requests SET status = $1, responded_at = NOW() WHERE id = $2`,
                [nextStatus, requestId]
            );

            if (action === 'accept') {
                await client.query(
                    `INSERT INTO team_members (team_id, user_id, is_leader)
                     VALUES ($1, $2, false)
                     ON CONFLICT (team_id, user_id) DO NOTHING`,
                    [teamId, joinReq.user_id]
                );
            }

            await client.query('COMMIT');
            return res.status(200).json({
                message: action === 'accept' ? 'Member added to team' : 'Join request rejected'
            });
        } catch (err) {
            await client.query('ROLLBACK');
            if (err.status) return res.status(err.status).json({ message: err.message });
            throw err;
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Respond join request error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

// ----------------------------------------------------------------
// DELETE TEAM (Leader only) — removes the team and everything tied to it
// ----------------------------------------------------------------
async function deleteTeam(req, res) {
    try {
        const { teamId } = req.params;
        const userId = req.user.id;

        if (!isValidId(teamId)) {
            return res.status(400).json({ message: 'Invalid team ID' });
        }

        const leaderCheck = await pool.query(
            `SELECT id FROM team_members WHERE team_id = $1 AND user_id = $2 AND is_leader = true`,
            [teamId, userId]
        );
        if (leaderCheck.rows.length === 0) {
            return res.status(403).json({ message: 'Only the team leader can delete the team' });
        }

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Optional tables may not exist (older databases) — never let them break the delete.
            const tryDelete = async (name, sql) => {
                await client.query(`SAVEPOINT ${name}`);
                try {
                    await client.query(sql, [teamId]);
                    await client.query(`RELEASE SAVEPOINT ${name}`);
                } catch (err) {
                    await client.query(`ROLLBACK TO SAVEPOINT ${name}`);
                }
            };
            const subIds = `(SELECT id FROM submissions WHERE team_id = $1)`;

            await tryDelete('sp_att', `DELETE FROM submission_attachments WHERE submission_id IN ${subIds}`);
            await tryDelete('sp_ai', `DELETE FROM submission_ai_reports WHERE submission_id IN ${subIds}`);
            await tryDelete('sp_rep', `DELETE FROM evaluation_reports WHERE submission_id IN ${subIds}`);
            await tryDelete('sp_insp', `DELETE FROM repo_inspections WHERE submission_id IN ${subIds}`);
            await tryDelete('sp_sub', `DELETE FROM submissions WHERE team_id = $1`);
            await tryDelete('sp_reg', `DELETE FROM hackathon_registrations WHERE team_id = $1`);
            await tryDelete('sp_inv', `DELETE FROM team_invitations WHERE team_id = $1`);
            await tryDelete('sp_jr', `DELETE FROM team_join_requests WHERE team_id = $1`);
            await client.query(`DELETE FROM team_members WHERE team_id = $1`, [teamId]);
            await client.query(`DELETE FROM teams WHERE id = $1`, [teamId]);

            await client.query('COMMIT');
            return res.status(200).json({ message: 'Team deleted successfully' });
        } catch (err) {
            await client.query('ROLLBACK');
            console.error('Delete team error:', err);
            return res.status(409).json({ message: 'This team cannot be deleted because other records still depend on it.' });
        } finally {
            client.release();
        }
    } catch (error) {
        console.error('Delete team error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}

export {
    deleteTeam,
    createTeam,
    getMyTeams,
    browseTeams,
    requestToJoinTeam,
    respondToJoinRequest,
    getTeamById,
    inviteMember,
    cancelInvitation,
    getMyInvitations,
    acceptInvitation,
    rejectInvitation,
    acceptInvitationById,
    rejectInvitationById,
    enrollTeam,
    removeMember
};
