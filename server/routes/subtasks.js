import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { parsePositiveInt, parseOptionalInt } from '../utils/validate.js';

const router = Router();

// All subtask endpoints require user authentication
router.use(requireAuth);

export async function toggleSubtaskCompletionHandler(req, res) {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid subtask ID.' });

        const { isCompleted } = req.body || {};
        if (typeof isCompleted !== 'boolean') {
            return res.status(400).json({ error: 'isCompleted (boolean) is required.' });
        }

        // Verify that the parent task belongs to the authenticated user
        const { rows: check } = await pool.query(
            `SELECT s.id FROM subtasks s
             JOIN tasks t ON s.task_id = t.id
             WHERE s.id = $1 AND t.user_id = $2`,
            [id, req.user.id]
        );
        if (check.length === 0) return res.status(404).json({ error: 'Subtask not found.' });

        // Enforce subtasks_completion_consistent: is_completed ↔ completed_at IS NOT NULL
        const { rows } = await pool.query(
            `UPDATE subtasks
             SET is_completed = $1,
                 completed_at = $2,
                 updated_at   = NOW()
             WHERE id = $3
             RETURNING *`,
            [isCompleted, isCompleted ? new Date() : null, id]
        );

        res.json({ subtask: rows[0] });
    } catch (error) {
        console.error('PATCH subtask error:', error);
        res.status(500).json({ error: 'Failed to update subtask.' });
    }
}

//   
// PATCH /api/subtasks/:id
// Body: { isCompleted: boolean }
//   
router.patch('/:id', toggleSubtaskCompletionHandler);

//   
// GET /api/subtasks?task_id=1
//   
router.get('/', async (req, res) => {
    try {
        const taskId = parsePositiveInt(req.query.task_id);
        if (!taskId) {
            return res.status(400).json({ error: 'Valid task_id query param is required.' });
        }

        // Verify task ownership
        const { rows: taskCheck } = await pool.query(
            'SELECT id FROM tasks WHERE id = $1 AND user_id = $2',
            [taskId, req.user.id]
        );
        if (taskCheck.length === 0) return res.status(404).json({ error: 'Task not found.' });

        const { rows } = await pool.query(
            'SELECT * FROM subtasks WHERE task_id = $1 ORDER BY position ASC',
            [taskId]
        );
        res.json({ subtasks: rows });
    } catch (error) {
        console.error('GET /api/subtasks error:', error);
        res.status(500).json({ error: 'Failed to fetch subtasks.' });
    }
});

//   
// POST /api/subtasks
// Body: { task_id, title, position? }
//   
router.post('/', async (req, res) => {
    try {
        const { task_id, title, position } = req.body || {};
        const taskId = parsePositiveInt(task_id);
        if (!taskId) {
            return res.status(400).json({ error: 'Valid task_id is required.' });
        }
        if (typeof title !== 'string' || !title.trim()) {
            return res.status(400).json({ error: 'task_id and title are required.' });
        }

        const posCheck = parseOptionalInt(position, 'position', { min: 0, nullable: true, defaultVal: 0 });
        if (!posCheck.valid) return res.status(400).json({ error: posCheck.error });

        // Verify task ownership
        const { rows: taskCheck } = await pool.query(
            'SELECT id FROM tasks WHERE id = $1 AND user_id = $2',
            [taskId, req.user.id]
        );
        if (taskCheck.length === 0) return res.status(404).json({ error: 'Task not found.' });

        const { rows } = await pool.query(
            `INSERT INTO subtasks (task_id, title, position)
             VALUES ($1, $2, $3)
             RETURNING *`,
            [taskId, title.trim().slice(0, 200), posCheck.value ?? 0]
        );
        res.status(201).json({ subtask: rows[0] });
    } catch (error) {
        console.error('POST /api/subtasks error:', error);
        res.status(500).json({ error: 'Failed to create subtask.' });
    }
});

//   
// DELETE /api/subtasks/:id
//   
router.delete('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid subtask ID.' });

        // Verify ownership through parent task
        const { rows: check } = await pool.query(
            `SELECT s.id FROM subtasks s
             JOIN tasks t ON s.task_id = t.id
             WHERE s.id = $1 AND t.user_id = $2`,
            [id, req.user.id]
        );
        if (check.length === 0) return res.status(404).json({ error: 'Subtask not found.' });

        await pool.query('DELETE FROM subtasks WHERE id = $1', [id]);
        res.json({ deletedId: id });
    } catch (error) {
        console.error('DELETE /api/subtasks/:id error:', error);
        res.status(500).json({ error: 'Failed to delete subtask.' });
    }
});

export default router;
