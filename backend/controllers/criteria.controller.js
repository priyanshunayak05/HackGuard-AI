
import pool from '../config/db.js';

function isValidId(value) {
    return (
        typeof value === 'string' &&
        /^[1-9]\d{0,18}$/.test(value) &&
        (value.length < 19 || value <= '9223372036854775807')
    );
}

// ----------------------------------------------------------------
// GET CRITERIA FOR A HACKATHON
// ----------------------------------------------------------------
async function getCriteria(req, res) {
    try {
        const { hackathonId } = req.params;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        // Check hackathon exists
        const hackathonCheck = await pool.query(
            `SELECT id, name FROM hackathons WHERE id = $1`,
            [hackathonId]
        );

        if (hackathonCheck.rows.length === 0) {
            return res.status(404).json({ message: 'Hackathon not found' });
        }

        const result = await pool.query(
            `SELECT
                id,
                name,
                description,
                weight,
                max_marks AS "maxMarks",
                is_enabled AS "isEnabled",
                evaluation_instructions AS "evaluationInstructions",
                sort_order AS "sortOrder",
                created_at AS "createdAt",
                updated_at AS "updatedAt"
             FROM evaluation_criteria
             WHERE hackathon_id = $1
             ORDER BY sort_order ASC, id ASC`,
            [hackathonId]
        );

        // Compute total weight for validation feedback
        const totalWeight = result.rows
            .filter(c => c.isEnabled)
            .reduce((sum, c) => sum + parseFloat(c.weight), 0);

        return res.status(200).json({
            hackathon: hackathonCheck.rows[0],
            criteria: result.rows,
            totalWeight: Math.round(totalWeight * 100) / 100
        });

    } catch (error) {
        console.error('Get criteria error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// ADD A CRITERION (Admin, owner only)
// ----------------------------------------------------------------
async function addCriterion(req, res) {
    try {
        const { hackathonId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId)) {
            return res.status(400).json({ message: 'Invalid hackathon ID' });
        }

        const { name, description, weight, maxMarks, evaluationInstructions } = req.body || {};

        if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
            return res.status(400).json({ message: 'Valid criterion name is required (max 100 characters)' });
        }

        const parsedWeight = parseFloat(weight);
        if (isNaN(parsedWeight) || parsedWeight < 0 || parsedWeight > 100) {
            return res.status(400).json({ message: 'Weight must be between 0 and 100' });
        }

        const parsedMaxMarks = parseFloat(maxMarks) || 100;
        if (parsedMaxMarks <= 0) {
            return res.status(400).json({ message: 'Max marks must be greater than 0' });
        }

        // Verify ownership
        const ownerCheck = await pool.query(
            `SELECT id FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(403).json({ message: 'You do not own this hackathon' });
        }

        // Get next sort order
        const sortResult = await pool.query(
            `SELECT COALESCE(MAX(sort_order), -1) + 1 AS next_order
             FROM evaluation_criteria WHERE hackathon_id = $1`,
            [hackathonId]
        );

        const result = await pool.query(
            `INSERT INTO evaluation_criteria
                (hackathon_id, name, description, weight, max_marks, evaluation_instructions, sort_order)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, name, description, weight, max_marks AS "maxMarks",
                       is_enabled AS "isEnabled", sort_order AS "sortOrder",
                       evaluation_instructions AS "evaluationInstructions"`,
            [
                hackathonId, name.trim(), description || null,
                parsedWeight, parsedMaxMarks,
                evaluationInstructions || null,
                sortResult.rows[0].next_order
            ]
        );

        return res.status(201).json({
            message: 'Evaluation criterion added',
            criterion: result.rows[0]
        });

    } catch (error) {
        console.error('Add criterion error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// UPDATE A CRITERION (Admin, owner only)
// ----------------------------------------------------------------
async function updateCriterion(req, res) {
    try {
        const { hackathonId, criterionId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId) || !isValidId(criterionId)) {
            return res.status(400).json({ message: 'Invalid IDs' });
        }

        // Verify ownership
        const ownerCheck = await pool.query(
            `SELECT id FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(403).json({ message: 'You do not own this hackathon' });
        }

        const { name, description, weight, maxMarks, isEnabled, evaluationInstructions } = req.body || {};

        const result = await pool.query(
            `UPDATE evaluation_criteria
             SET
                name = COALESCE($1, name),
                description = COALESCE($2, description),
                weight = COALESCE($3, weight),
                max_marks = COALESCE($4, max_marks),
                is_enabled = COALESCE($5, is_enabled),
                evaluation_instructions = COALESCE($6, evaluation_instructions),
                updated_at = NOW()
             WHERE id = $7 AND hackathon_id = $8
             RETURNING id, name, description, weight, max_marks AS "maxMarks",
                       is_enabled AS "isEnabled", sort_order AS "sortOrder",
                       evaluation_instructions AS "evaluationInstructions"`,
            [
                name?.trim() || null, description !== undefined ? description : null,
                weight !== undefined ? parseFloat(weight) : null,
                maxMarks !== undefined ? parseFloat(maxMarks) : null,
                isEnabled !== undefined ? isEnabled : null,
                evaluationInstructions !== undefined ? evaluationInstructions : null,
                criterionId, hackathonId
            ]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Criterion not found' });
        }

        return res.status(200).json({
            message: 'Criterion updated',
            criterion: result.rows[0]
        });

    } catch (error) {
        console.error('Update criterion error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


// ----------------------------------------------------------------
// DELETE A CRITERION (Admin, owner only)
// ----------------------------------------------------------------
async function deleteCriterion(req, res) {
    try {
        const { hackathonId, criterionId } = req.params;
        const adminId = req.user.id;

        if (!isValidId(hackathonId) || !isValidId(criterionId)) {
            return res.status(400).json({ message: 'Invalid IDs' });
        }

        const ownerCheck = await pool.query(
            `SELECT id FROM hackathons WHERE id = $1 AND created_by_admin_id = $2`,
            [hackathonId, adminId]
        );

        if (ownerCheck.rows.length === 0) {
            return res.status(403).json({ message: 'You do not own this hackathon' });
        }

        const result = await pool.query(
            `DELETE FROM evaluation_criteria WHERE id = $1 AND hackathon_id = $2 RETURNING id`,
            [criterionId, hackathonId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: 'Criterion not found' });
        }

        return res.status(200).json({ message: 'Criterion deleted' });

    } catch (error) {
        console.error('Delete criterion error:', error);
        return res.status(500).json({ message: 'Internal server error' });
    }
}


export { getCriteria, addCriterion, updateCriterion, deleteCriterion };
