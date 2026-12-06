import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { getTodayInTimezone } from '../streakPet.js';
import { toggleSubtaskCompletionHandler } from './subtasks.js';
import {
    parsePositiveInt,
    parseOptionalInt,
    parseOptionalNumber,
    normalizeDateInput,
    normalizeTimestampInput,
    emptyToNull,
} from '../utils/validate.js';

const router = Router();

// All task routes require authentication
router.use(requireAuth);

const VALID_TASK_TYPES     = new Set(['one_time', 'daily', 'weekly', 'progressive']);
const VALID_PRIORITIES     = new Set(['low', 'medium', 'high']);
const VALID_DIFFICULTIES   = new Set(['easy', 'moderate', 'hard']);
const VALID_STATUSES       = new Set(['pending', 'in_progress', 'completed', 'cancelled']);
const VALID_CHANGE_SOURCES = new Set(['manual', 'ai_accepted']);

const TASK_SELECT_COLUMNS = `
    t.id,
    t.user_id,
    t.category_id,
    t.title,
    t.description,
    t.task_type,
    t.priority,
    t.difficulty,
    t.status,
    TO_CHAR(t.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
    TO_CHAR(t.start_date, 'YYYY-MM-DD') AS start_date,
    TO_CHAR(t.end_date, 'YYYY-MM-DD') AS end_date,
    t.days_of_week,
    t.repeat_days,
    t.reminder_minutes,
    t.completion_dates,
    t.progress_unit,
    t.progress_entries,
    t.ai_chat,
    t.due_at,
    t.estimated_minutes,
    t.advance_notice_minutes,
    t.current_progress,
    t.target_progress,
    t.completed_at,
    t.created_at,
    t.updated_at
`;

/**
 * Normalizes daysOfWeek input into a VARCHAR(20)-safe string (e.g. 'M,W,F') or null.
 */
function normalizeDaysOfWeek(val) {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (Array.isArray(val)) {
        const joined = val.map((v) => String(v).trim()).filter(Boolean).join(',');
        return joined ? joined.slice(0, 20) : null;
    }
    const str = String(val).trim();
    return str ? str.slice(0, 20) : null;
}

function checkEnum(val, validSet, fieldName) {
    if (val === undefined || val === null || val === '') return null;
    if (typeof val !== 'string' || !validSet.has(val)) {
        return `${fieldName} must be one of: ${[...validSet].join(', ')}.`;
    }
    return null;
}

function validateTaskPayload(body, { isCreate }) {
    const {
        title, description, categoryId, taskType, priority, difficulty,
        status, scheduledDate, daysOfWeek, dueAt, estimatedMinutes,
        advanceNoticeMinutes, currentProgress, targetProgress,
        startDate, endDate, repeatDays, reminderMinutes,
        completionDates, progressUnit, progressEntries, aiChat,
        changeSource,
    } = body;

    let cleanTitle;
    if (title !== undefined) {
        if (typeof title !== 'string' || !title.trim()) {
            return { error: isCreate ? 'title is required.' : 'title cannot be empty.' };
        }
        cleanTitle = title.trim();
        if (cleanTitle.length > 200) {
            return { error: 'title must be 200 characters or fewer.' };
        }
    } else if (isCreate) {
        return { error: 'title is required.' };
    }

    let cleanCategoryId;
    if (categoryId !== undefined) {
        if (categoryId === null || categoryId === '') {
            cleanCategoryId = null;
        } else {
            const parsedCat = parsePositiveInt(categoryId);
            if (!parsedCat) return { error: 'categoryId must be a positive integer.' };
            cleanCategoryId = parsedCat;
        }
    }

    const enumChecks = [
        checkEnum(taskType, VALID_TASK_TYPES, 'taskType'),
        checkEnum(priority, VALID_PRIORITIES, 'priority'),
        checkEnum(difficulty, VALID_DIFFICULTIES, 'difficulty'),
        checkEnum(status, VALID_STATUSES, 'status'),
        checkEnum(changeSource, VALID_CHANGE_SOURCES, 'changeSource'),
    ];
    const enumError = enumChecks.find(Boolean);
    if (enumError) return { error: enumError };

    const schedCheck = normalizeDateInput(scheduledDate);
    if (!schedCheck.valid) return { error: 'scheduledDate must be a valid YYYY-MM-DD date.' };

    const dueCheck = normalizeTimestampInput(dueAt);
    if (!dueCheck.valid) return { error: 'dueAt must be a valid date/time.' };

    const startCheck = normalizeDateInput(startDate);
    if (!startCheck.valid) return { error: 'startDate must be a valid YYYY-MM-DD date.' };
    const endCheck = normalizeDateInput(endDate);
    if (!endCheck.valid) return { error: 'endDate must be a valid YYYY-MM-DD date.' };

    const estCheck = parseOptionalInt(estimatedMinutes, 'estimatedMinutes', { min: 1, nullable: true });
    if (!estCheck.valid) return { error: estCheck.error };

    const advCheck = parseOptionalInt(advanceNoticeMinutes, 'advanceNoticeMinutes', { min: 0, nullable: true });
    if (!advCheck.valid) return { error: advCheck.error };

    const curProgCheck = parseOptionalNumber(currentProgress, 'currentProgress', { min: 0, nullable: true, defaultVal: 0 });
    if (!curProgCheck.valid) return { error: curProgCheck.error };

    const tgtProgCheck = parseOptionalNumber(targetProgress, 'targetProgress', { min: 0, exclusiveMin: true, nullable: true });
    if (!tgtProgCheck.valid) return { error: tgtProgCheck.error };
    if (taskType === 'progressive' && (!tgtProgCheck.value || tgtProgCheck.value <= 0)) {
        return { error: 'targetProgress must be greater than 0 for progressive tasks.' };
    }

    const reminderCheck = parseOptionalInt(reminderMinutes, 'reminderMinutes', { min: 0, nullable: true });
    if (!reminderCheck.valid) return { error: reminderCheck.error };

    let cleanRepeatDays;
    if (repeatDays !== undefined && repeatDays !== null) {
        if (!Array.isArray(repeatDays) || repeatDays.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
            return { error: 'repeatDays must contain weekday numbers from 0 to 6.' };
        }
        cleanRepeatDays = [...new Set(repeatDays)].sort((a, b) => a - b);
    }

    if (taskType === 'weekly' && (!Array.isArray(repeatDays) || repeatDays.length === 0)) {
        return { error: 'Pick at least one day' };
    }

    return {
        fields: {
            title:                  cleanTitle,
            description:            emptyToNull(description),
            category_id:            cleanCategoryId,
            task_type:              taskType === '' ? undefined : taskType,
            priority:               priority === '' ? undefined : priority,
            difficulty:             difficulty === '' ? undefined : difficulty,
            status:                 status === '' ? undefined : status,
            scheduled_date:         schedCheck.value,
            days_of_week:           normalizeDaysOfWeek(daysOfWeek),
            due_at:                 dueCheck.value,
            estimated_minutes:      estCheck.value,
            advance_notice_minutes: advCheck.value,
            current_progress:       curProgCheck.value,
            target_progress:        tgtProgCheck.value,
            start_date:             startCheck.value,
            end_date:               endCheck.value,
            repeat_days:            cleanRepeatDays,
            reminder_minutes:       reminderCheck.value,
            completion_dates:       Array.isArray(completionDates)
                ? completionDates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(String(date)))
                : undefined,
            progress_unit:          typeof progressUnit === 'string' ? progressUnit.trim().slice(0, 40) || null : undefined,
            progress_entries:       Array.isArray(progressEntries) ? JSON.stringify(progressEntries) : undefined,
            ai_chat:                Array.isArray(aiChat) ? JSON.stringify(aiChat) : undefined,
        },
    };
}

// ─────────────────────────────────────────────────────────
// Helper: fetch a single task with subtasks (owned by user)
// ─────────────────────────────────────────────────────────
async function fetchTaskWithSubtasks(taskId, userId, queryable = pool) {
    const { rows } = await queryable.query(
        `SELECT ${TASK_SELECT_COLUMNS},
                c.name      AS category_name,
                c.color_hex AS category_color,
                COALESCE(
                    json_agg(
                        json_build_object(
                            'id',          s.id,
                            'title',       s.title,
                            'position',    s.position,
                            'isCompleted', s.is_completed,
                            'completedAt', s.completed_at
                        ) ORDER BY s.position
                    ) FILTER (WHERE s.id IS NOT NULL),
                    '[]'
                ) AS subtasks
         FROM tasks t
         LEFT JOIN categories c ON t.category_id = c.id
         LEFT JOIN subtasks s   ON s.task_id = t.id
         WHERE t.id = $1 AND t.user_id = $2
         GROUP BY t.id, c.name, c.color_hex`,
        [taskId, userId]
    );
    return rows[0] || null;
}

async function getUserToday(userId, queryable = pool) {
    const { rows } = await queryable.query(
        'SELECT timezone FROM users WHERE id = $1',
        [userId]
    );
    return getTodayInTimezone(rows[0]?.timezone || 'Asia/Manila');
}

// ─────────────────────────────────────────────────────────
// GET /api/tasks
// Query params: ?status= &categoryId= &date= &month=
// Returns all tasks for the logged-in user, each with subtasks[]
// ─────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
    try {
        const { status, categoryId, date, month } = req.query;

        // Build dynamic WHERE clause
        const conditions = ['t.user_id = $1'];
        const values     = [req.user.id];
        let   paramIdx   = 2;

        if (status) {
            if (!VALID_STATUSES.has(status)) {
                return res.status(400).json({ error: 'Invalid status filter.' });
            }
            conditions.push(`t.status = $${paramIdx++}`);
            values.push(status);
        }
        if (categoryId) {
            const parsedCat = parsePositiveInt(categoryId);
            if (!parsedCat) {
                return res.status(400).json({ error: 'categoryId must be a positive integer.' });
            }
            conditions.push(`t.category_id = $${paramIdx++}`);
            values.push(parsedCat);
        }
        if (date) {
            const dateCheck = normalizeDateInput(date);
            if (!dateCheck.valid || !dateCheck.value) {
                return res.status(400).json({ error: 'date must be a valid YYYY-MM-DD date.' });
            }
            conditions.push(`t.scheduled_date = $${paramIdx++}`);
            values.push(dateCheck.value);
        } else if (month) {
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month).trim())) {
                return res.status(400).json({ error: 'month must be in YYYY-MM format.' });
            }
            conditions.push(`TO_CHAR(t.scheduled_date, 'YYYY-MM') = $${paramIdx++}`);
            values.push(String(month).trim());
        }

        const whereClause = conditions.join(' AND ');

        const { rows } = await pool.query(
            `SELECT ${TASK_SELECT_COLUMNS},
                    c.name      AS category_name,
                    c.color_hex AS category_color,
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'id',          s.id,
                                'title',       s.title,
                                'position',    s.position,
                                'isCompleted', s.is_completed,
                                'completedAt', s.completed_at
                            ) ORDER BY s.position
                        ) FILTER (WHERE s.id IS NOT NULL),
                        '[]'
                    ) AS subtasks
             FROM tasks t
             LEFT JOIN categories c ON t.category_id = c.id
             LEFT JOIN subtasks s   ON s.task_id = t.id
             WHERE ${whereClause}
             GROUP BY t.id, c.name, c.color_hex
             ORDER BY t.scheduled_date ASC NULLS LAST, t.due_at ASC NULLS LAST`,
            values
        );

        res.json({ tasks: rows });
    } catch (error) {
        console.error('GET /api/tasks error:', error);
        res.status(500).json({ error: 'Failed to fetch tasks.' });
    }
});

// ─────────────────────────────────────────────────────────
// GET /api/tasks/:id
// ─────────────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid task ID.' });

        const task = await fetchTaskWithSubtasks(id, req.user.id);
        if (!task) return res.status(404).json({ error: 'Task not found.' });
        res.json({ task });
    } catch (error) {
        console.error('GET /api/tasks/:id error:', error);
        res.status(500).json({ error: 'Failed to fetch task.' });
    }
});

// ─────────────────────────────────────────────────────────
// POST /api/tasks
// Body: { title, description?, categoryId?, taskType?, priority?,
//         difficulty?, scheduledDate?, daysOfWeek?, dueAt?,
//         estimatedMinutes?, advanceNoticeMinutes?,
//         currentProgress?, targetProgress?, subtasks?: string[] }
// ─────────────────────────────────────────────────────────
export async function createTaskForUser(userId, body = {}, queryable = pool) {
    const check = validateTaskPayload(body, { isCreate: true });
    if (check.error) {
        const err = new Error(check.error);
        err.status = 400;
        throw err;
    }

    const f = check.fields;
    const today = await getUserToday(userId, queryable);
    if (['daily', 'weekly'].includes(f.task_type || body.taskType) && !f.start_date) {
        f.start_date = today;
    }
    if ([f.scheduled_date, f.start_date, f.end_date].some((date) => date && date < today)) {
        const err = new Error('Choose today or a future date for this task.');
        err.status = 400;
        throw err;
    }
    if (f.start_date && f.end_date && f.end_date < f.start_date) {
        const err = new Error('The end date must be on or after the start date.');
        err.status = 400;
        throw err;
    }
    if (f.due_at && new Date(f.due_at).getTime() < Date.now()) {
        const err = new Error('Choose a future due time.');
        err.status = 400;
        throw err;
    }

    const { rows } = await queryable.query(
        `INSERT INTO tasks (
            user_id, category_id, title, description, task_type,
            priority, difficulty, scheduled_date, days_of_week,
            due_at, estimated_minutes, advance_notice_minutes,
            current_progress, target_progress, start_date, end_date,
            repeat_days, reminder_minutes, completion_dates,
            progress_unit, progress_entries, ai_chat
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)
         RETURNING id`,
        [
            userId,
            f.category_id            ?? null,
            f.title,
            f.description            ?? null,
            f.task_type              || 'one_time',
            f.priority               || 'medium',
            f.difficulty             || 'moderate',
            f.scheduled_date         ?? null,
            f.days_of_week           ?? null,
            f.due_at                 ?? null,
            f.estimated_minutes      ?? null,
            f.advance_notice_minutes ?? null,
            f.current_progress       ?? 0,
            f.target_progress        ?? null,
            f.start_date             ?? null,
            f.end_date               ?? null,
            f.repeat_days            ?? null,
            f.reminder_minutes       ?? null,
            '{}',
            f.progress_unit          ?? null,
            f.progress_entries       ?? '[]',
            f.ai_chat                ?? '[]',
        ]
    );

    const newTaskId = rows[0].id;

    const cleanSubtasks = Array.isArray(body.subtasks)
        ? body.subtasks
            .map((s) => (typeof s === 'string' ? s : s?.title || '').trim().slice(0, 200))
            .filter(Boolean)
        : [];

    if (cleanSubtasks.length > 0) {
        const placeholders = cleanSubtasks
            .map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`)
            .join(', ');
        const flatParams = cleanSubtasks.flatMap((subTitle, i) => [
            newTaskId,
            subTitle,
            i,
        ]);
        await queryable.query(
            `INSERT INTO subtasks (task_id, title, position) VALUES ${placeholders}`,
            flatParams
        );
    }

    return fetchTaskWithSubtasks(newTaskId, userId, queryable);
}

export async function createTasksForUser(userId, taskBodies) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const createdTasks = [];
        for (const taskBody of taskBodies) {
            createdTasks.push(await createTaskForUser(userId, taskBody, client));
        }
        await client.query('COMMIT');
        return createdTasks;
    } catch (error) {
        await client.query('ROLLBACK');
        throw error;
    } finally {
        client.release();
    }
}

router.post('/', async (req, res) => {
    try {
        const task = await createTaskForUser(req.user.id, req.body || {});
        res.status(201).json({ task });
    } catch (error) {
        if (error?.status === 400) {
            return res.status(400).json({ error: error.message });
        }
        if (error?.code === '23503') {
            return res.status(400).json({ error: 'Invalid categoryId.' });
        }
        console.error('POST /api/tasks error:', error);
        res.status(500).json({ error: 'Failed to create task.' });
    }
});

// ─────────────────────────────────────────────────────────
// PUT & PATCH /api/tasks/:id
// Body: any subset of task fields
// Handles: completion constraint, schedule history
// ─────────────────────────────────────────────────────────
async function updateTaskHandler(req, res) {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid task ID.' });

        const body = req.body || {};
        const check = validateTaskPayload(body, { isCreate: false });
        if (check.error) return res.status(400).json({ error: check.error });

        // 1. Fetch existing task (must belong to this user)
        const { rows: existing } = await pool.query(
            `SELECT id, status, task_type,
                    TO_CHAR(scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
                    TO_CHAR(start_date, 'YYYY-MM-DD') AS start_date,
                    TO_CHAR(end_date, 'YYYY-MM-DD') AS end_date,
                    due_at
             FROM tasks WHERE id = $1 AND user_id = $2`,
            [id, req.user.id]
        );
        if (existing.length === 0) return res.status(404).json({ error: 'Task not found.' });
        const old = existing[0];

        const updates = Object.entries(check.fields).filter(([, v]) => v !== undefined);
        if (updates.length === 0) {
            return res.status(400).json({ error: 'No fields provided to update.' });
        }

        const today = await getUserToday(req.user.id);
        const changedPastDate = [
            ['scheduled_date', old.scheduled_date],
            ['start_date', old.start_date],
            ['end_date', old.end_date],
        ].some(([field, oldValue]) => {
            const value = check.fields[field];
            return value !== undefined && value !== oldValue && value !== null && value < today;
        });
        const nextDueTime = check.fields.due_at === undefined
            ? undefined
            : check.fields.due_at === null
                ? null
                : new Date(check.fields.due_at).getTime();
        const oldDueTime = old.due_at ? new Date(old.due_at).getTime() : null;
        const changedPastDueTime = nextDueTime !== undefined &&
            nextDueTime !== oldDueTime &&
            nextDueTime !== null &&
            nextDueTime < Date.now();
        if (changedPastDate || changedPastDueTime) {
            return res.status(400).json({ error: 'Choose today or a future date and time.' });
        }
        const nextStartDate = check.fields.start_date !== undefined ? check.fields.start_date : old.start_date;
        const nextEndDate = check.fields.end_date !== undefined ? check.fields.end_date : old.end_date;
        if (nextStartDate && nextEndDate && nextEndDate < nextStartDate) {
            return res.status(400).json({ error: 'The end date must be on or after the start date.' });
        }

        // 2. Handle completion constraint automatically (only set completed_at on transition)
        //    tasks_completion_consistent: status='completed' ↔ completed_at IS NOT NULL
        const newStatus = check.fields.status ?? old.status;
        if (old.status !== 'completed' && newStatus === 'completed') {
            updates.push(['completed_at', new Date()]);
        } else if (old.status === 'completed' && newStatus !== 'completed') {
            updates.push(['completed_at', null]);
        }

        updates.push(['updated_at', new Date()]);

        const setClause = updates.map(([k], i) => `${k} = $${i + 1}`).join(', ');
        const values    = updates.map(([, v]) => v);

        await pool.query(
            `UPDATE tasks SET ${setClause} WHERE id = $${values.length + 1} AND user_id = $${values.length + 2}`,
            [...values, id, req.user.id]
        );

        if (Array.isArray(body.subtasks)) {
            await pool.query('DELETE FROM subtasks WHERE task_id = $1', [id]);
            const cleanSubtasks = body.subtasks
                .map((step) => (typeof step === 'string' ? step : step?.title || '').trim().slice(0, 200))
                .filter(Boolean);
            for (let position = 0; position < cleanSubtasks.length; position += 1) {
                await pool.query(
                    'INSERT INTO subtasks (task_id, title, position) VALUES ($1, $2, $3)',
                    [id, cleanSubtasks[position], position]
                );
            }
        }

        // 3. Record schedule history if scheduled_date actually changed
        const newDate = check.fields.scheduled_date;
        if (newDate !== undefined && newDate !== old.scheduled_date) {
            const { changeSource, reason } = body;
            await pool.query(
                `INSERT INTO task_schedule_history
                    (task_id, old_scheduled_date, new_scheduled_date, change_source, reason)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    id,
                    old.scheduled_date,
                    newDate,
                    changeSource || 'manual',
                    emptyToNull(reason) ?? null,
                ]
            );
        }

        const task = await fetchTaskWithSubtasks(id, req.user.id);
        res.json({ task });
    } catch (error) {
        if (error?.code === '23503') {
            return res.status(400).json({ error: 'Invalid categoryId.' });
        }
        console.error('UPDATE /api/tasks/:id error:', error);
        res.status(500).json({ error: 'Failed to update task.' });
    }
}

router.put('/:id', updateTaskHandler);
router.patch('/:id', updateTaskHandler);

// ─────────────────────────────────────────────────────────
// DELETE /api/tasks/:id
// ─────────────────────────────────────────────────────────
router.delete('/:id', async (req, res) => {
    try {
        const id = parsePositiveInt(req.params.id);
        if (!id) return res.status(400).json({ error: 'Invalid task ID.' });

        const { rows } = await pool.query(
            'DELETE FROM tasks WHERE id = $1 AND user_id = $2 RETURNING id',
            [id, req.user.id]
        );
        if (rows.length === 0) return res.status(404).json({ error: 'Task not found.' });
        res.json({ deletedId: rows[0].id });
    } catch (error) {
        console.error('DELETE /api/tasks/:id error:', error);
        res.status(500).json({ error: 'Failed to delete task.' });
    }
});

// ─────────────────────────────────────────────────────────
// PATCH /api/tasks/subtasks/:id
// ─────────────────────────────────────────────────────────
router.patch('/subtasks/:id', toggleSubtaskCompletionHandler);

export default router;
