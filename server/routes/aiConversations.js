import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { parsePositiveInt } from '../utils/validate.js';

const router = Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
    try {
        const rawTaskId = req.query.taskId;
        const values = [req.user.id];
        let taskFilter = '';

        if (rawTaskId !== undefined && rawTaskId !== '') {
            const taskId = parsePositiveInt(rawTaskId);
            if (!taskId) return res.status(400).json({ error: 'taskId must be a positive integer.' });
            values.push(taskId);
            taskFilter = ' AND c.task_id = $2';
        }

        const { rows } = await pool.query(
            `SELECT c.id, c.user_id, c.task_id, c.title, c.feature, c.interaction_id,
                    c.created_at, c.updated_at, t.title AS task_title
             FROM ai_conversations c
             LEFT JOIN tasks t ON c.task_id = t.id
             WHERE c.user_id = $1${taskFilter}
             ORDER BY c.updated_at DESC, c.id DESC`,
            values
        );

        res.json({ conversations: rows });
    } catch (error) {
        console.error('GET /api/ai/conversations error:', error);
        res.status(500).json({ error: 'Failed to load AI conversations.' });
    }
});

router.get('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid conversation ID.' });

        const { rows: convRows } = await pool.query(
            `SELECT c.id, c.user_id, c.task_id, c.title, c.feature, c.interaction_id,
                    c.created_at, c.updated_at, t.title AS task_title
             FROM ai_conversations c
             LEFT JOIN tasks t ON c.task_id = t.id
             WHERE c.id = $1 AND c.user_id = $2`,
            [id, req.user.id]
        );
        if (!convRows.length) return res.status(404).json({ error: 'Conversation not found.' });

        const { rows: messages } = await pool.query(
            `SELECT id, conversation_id, role, content, structured_output, created_at
             FROM ai_messages
             WHERE conversation_id = $1
             ORDER BY id ASC`,
            [id]
        );

        res.json({ conversation: convRows[0], messages });
    } catch (error) {
        console.error('GET /api/ai/conversations/:id error:', error);
        res.status(500).json({ error: 'Failed to load conversation messages.' });
    }
});

router.post('/', async (req, res) => {
    try {
        const body = req.body || {};
        const rawTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 200) : '';
        const feature = typeof body.feature === 'string' && body.feature.trim()
            ? body.feature.trim().slice(0, 40)
            : 'coach';
        const interactionId = typeof body.interactionId === 'string' && body.interactionId.trim()
            ? body.interactionId.trim()
            : null;

        let taskId = null;
        if (body.taskId !== undefined && body.taskId !== null && body.taskId !== '') {
            taskId = parsePositiveInt(body.taskId);
            if (!taskId) return res.status(400).json({ error: 'taskId must be a positive integer.' });
            const { rows: taskRows } = await pool.query(
                'SELECT id FROM tasks WHERE id = $1 AND user_id = $2',
                [taskId, req.user.id]
            );
            if (!taskRows.length) return res.status(404).json({ error: 'Task not found.' });
        }

        const { rows } = await pool.query(
            `INSERT INTO ai_conversations (user_id, task_id, title, feature, interaction_id)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [req.user.id, taskId, rawTitle || 'New Conversation', feature, interactionId]
        );

        res.status(201).json({ conversation: rows[0] });
    } catch (error) {
        console.error('POST /api/ai/conversations error:', error);
        res.status(500).json({ error: 'Failed to create conversation.' });
    }
});

router.post('/:id/messages', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid conversation ID.' });

        const { rows: convRows } = await pool.query(
            'SELECT * FROM ai_conversations WHERE id = $1 AND user_id = $2',
            [id, req.user.id]
        );
        if (!convRows.length) return res.status(404).json({ error: 'Conversation not found.' });

        const body = req.body || {};
        const role = body.role === 'assistant' ? 'assistant' : 'user';
        const content = typeof body.content === 'string' ? body.content.trim() : '';
        if (!content) return res.status(400).json({ error: 'content is required.' });

        const structuredOutput = body.structuredOutput && typeof body.structuredOutput === 'object'
            ? JSON.stringify(body.structuredOutput)
            : null;

        const { rows: msgRows } = await pool.query(
            `INSERT INTO ai_messages (conversation_id, role, content, structured_output)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [id, role, content, structuredOutput]
        );

        const nextInteractionId = typeof body.interactionId === 'string' && body.interactionId.trim()
            ? body.interactionId.trim()
            : convRows[0].interaction_id;
        const nextTitle = typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 200)
            : convRows[0].title;

        await pool.query(
            `UPDATE ai_conversations
             SET interaction_id = $1, title = $2, updated_at = NOW()
             WHERE id = $3`,
            [nextInteractionId, nextTitle, id]
        );

        res.status(201).json({ message: msgRows[0] });
    } catch (error) {
        console.error('POST /api/ai/conversations/:id/messages error:', error);
        res.status(500).json({ error: 'Failed to save message.' });
    }
});

router.delete('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid conversation ID.' });

        const { rows } = await pool.query(
            'DELETE FROM ai_conversations WHERE id = $1 AND user_id = $2 RETURNING id',
            [id, req.user.id]
        );
        if (!rows.length) return res.status(404).json({ error: 'Conversation not found.' });

        res.json({ deletedId: rows[0].id });
    } catch (error) {
        console.error('DELETE /api/ai/conversations/:id error:', error);
        res.status(500).json({ error: 'Failed to delete conversation.' });
    }
});

export default router;
