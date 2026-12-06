import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
    parsePositiveInt,
    normalizeDateInput,
    emptyToNull,
} from '../utils/validate.js';

const router = Router();

// All journal routes require authentication
router.use(requireAuth);

const JOURNAL_COLUMNS = `
    id, user_id, task_id, title, content, ai_reflection,
    TO_CHAR(entry_date, 'YYYY-MM-DD') AS entry_date,
    mood, tag, created_at, updated_at
`;

//   
// GET /api/journals
// Query params: ?sort=newest|oldest|title&taskId=
//   
router.get('/', async (req, res) => {
    try {
        const { sort, taskId: rawTaskId } = req.query;

        const orderMap = {
            oldest: 'entry_date ASC,  created_at ASC',
            title:  'title ASC NULLS LAST',
            newest: 'entry_date DESC, created_at DESC',
        };
        const orderClause = orderMap[sort] ?? orderMap.newest;
        const values = [req.user.id];
        let taskCondition = '';
        if (rawTaskId !== undefined) {
            const taskId = parsePositiveInt(rawTaskId);
            if (!taskId) return res.status(400).json({ error: 'taskId must be a positive integer.' });
            values.push(taskId);
            taskCondition = ' AND task_id = $2';
        }

        const { rows } = await pool.query(
            `SELECT ${JOURNAL_COLUMNS}
             FROM journal_entries
             WHERE user_id = $1${taskCondition}
             ORDER BY ${orderClause}`,
            values
        );

        res.json({ entries: rows });
    } catch (error) {
        console.error('GET /api/journals error:', error);
        res.status(500).json({ error: 'Failed to fetch journal entries.' });
    }
});

//   
// GET /api/journals/:id
//   
router.get('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid journal ID.' });

        const { rows } = await pool.query(
            `SELECT ${JOURNAL_COLUMNS} FROM journal_entries WHERE id = $1 AND user_id = $2`,
            [id, req.user.id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Journal entry not found.' });
        res.json({ entry: rows[0] });
    } catch (error) {
        console.error('GET /api/journals/:id error:', error);
        res.status(500).json({ error: 'Failed to fetch journal entry.' });
    }
});

//   
// POST /api/journals
// Body: { title?, content, entryDate, mood?, tag?, taskId? }
//   
router.post('/', async (req, res) => {
    try {
        const { title, content, entryDate, mood, tag, taskId: rawTaskId, aiReflection } = req.body || {};

        if (typeof content !== 'string' || !content.trim()) {
            return res.status(400).json({ error: 'content is required.' });
        }

        let taskId = null;
        if (rawTaskId !== undefined && rawTaskId !== null && rawTaskId !== '') {
            taskId = parsePositiveInt(rawTaskId);
            if (!taskId) return res.status(400).json({ error: 'taskId must be a positive integer.' });
            const { rows: taskRows } = await pool.query(
                'SELECT id FROM tasks WHERE id = $1 AND user_id = $2',
                [taskId, req.user.id]
            );
            if (taskRows.length === 0) return res.status(404).json({ error: 'Task not found.' });
        }

        const dateCheck = normalizeDateInput(entryDate);
        if (!dateCheck.valid || !dateCheck.value) {
            return res.status(400).json({ error: 'entryDate must be a valid YYYY-MM-DD date.' });
        }

        const { rows } = await pool.query(
            `INSERT INTO journal_entries (user_id, task_id, title, content, entry_date, mood, tag, ai_reflection)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING ${JOURNAL_COLUMNS}`,
            [
                req.user.id,
                taskId,
                emptyToNull(title, 200) ?? null,
                content.trim(),
                dateCheck.value,
                emptyToNull(mood, 20)   ?? null,
                emptyToNull(tag, 50)    ?? null,
                typeof aiReflection === 'string' && aiReflection.trim() ? aiReflection.trim() : null,
            ]
        );

        res.status(201).json({ entry: rows[0] });
    } catch (error) {
        if (error?.code === '23503') {
            return res.status(404).json({ error: 'Task not found.' });
        }
        console.error('POST /api/journals error:', error);
        res.status(500).json({ error: 'Failed to create journal entry.' });
    }
});

//   
// PUT & PATCH /api/journals/:id
// Body: { title?, content?, entryDate?, mood?, tag?, taskId? }
//   
async function updateJournalHandler(req, res) {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid journal ID.' });

        const { title, content, entryDate, mood, tag, taskId: rawTaskId, aiReflection } = req.body || {};

        if (content !== undefined && (typeof content !== 'string' || !content.trim())) {
            return res.status(400).json({ error: 'content cannot be empty.' });
        }

        let taskIdUpdate;
        if (rawTaskId !== undefined) {
            taskIdUpdate = null;
            if (rawTaskId !== null && rawTaskId !== '') {
                taskIdUpdate = parsePositiveInt(rawTaskId);
                if (!taskIdUpdate) return res.status(400).json({ error: 'taskId must be a positive integer.' });
                const { rows: taskRows } = await pool.query(
                    'SELECT id FROM tasks WHERE id = $1 AND user_id = $2',
                    [taskIdUpdate, req.user.id]
                );
                if (taskRows.length === 0) return res.status(404).json({ error: 'Task not found.' });
            }
        }

        let normalizedDate;
        if (entryDate !== undefined) {
            const dateCheck = normalizeDateInput(entryDate);
            if (!dateCheck.valid || !dateCheck.value) {
                return res.status(400).json({ error: 'entryDate must be a valid YYYY-MM-DD date.' });
            }
            normalizedDate = dateCheck.value;
        }

        const fieldMap = {
            title:         emptyToNull(title, 200),
            content:       content !== undefined ? content.trim() : undefined,
            entry_date:    normalizedDate,
            mood:          emptyToNull(mood, 20),
            tag:           emptyToNull(tag, 50),
            task_id:       taskIdUpdate,
            ai_reflection: aiReflection !== undefined
                ? (typeof aiReflection === 'string' && aiReflection.trim() ? aiReflection.trim() : null)
                : undefined,
        };
        const updates = Object.entries(fieldMap).filter(([, v]) => v !== undefined);

        if (updates.length === 0) {
            return res.status(400).json({ error: 'No fields provided to update.' });
        }

        const setClause = updates.map(([k], i) => `${k} = $${i + 1}`).join(', ');
        const values    = updates.map(([, v]) => v);

        const { rows } = await pool.query(
            `UPDATE journal_entries
             SET ${setClause}, updated_at = NOW()
             WHERE id = $${values.length + 1} AND user_id = $${values.length + 2}
             RETURNING ${JOURNAL_COLUMNS}`,
            [...values, id, req.user.id]
        );

        if (rows.length === 0) return res.status(404).json({ error: 'Journal entry not found.' });
        res.json({ entry: rows[0] });
    } catch (error) {
        if (error?.code === '23503') {
            return res.status(404).json({ error: 'Task not found.' });
        }
        console.error('UPDATE /api/journals/:id error:', error);
        res.status(500).json({ error: 'Failed to update journal entry.' });
    }
}

router.put('/:id', updateJournalHandler);
router.patch('/:id', updateJournalHandler);

//   
// DELETE /api/journals/:id
//   
router.delete('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid journal ID.' });

        const { rows } = await pool.query(
            'DELETE FROM journal_entries WHERE id = $1 AND user_id = $2 RETURNING id',
            [id, req.user.id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Journal entry not found.' });
        res.json({ deletedId: rows[0].id });
    } catch (error) {
        console.error('DELETE /api/journals/:id error:', error);
        res.status(500).json({ error: 'Failed to delete journal entry.' });
    }
});

export default router;
