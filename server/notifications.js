import webpush from 'web-push';
import pool from './db.js';
import {
    addLocalDays,
    getLocalDateTime,
    localDateTimeToUtc,
} from './notification-time.js';

export const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';

let isPushConfigured = Boolean(
    vapidPublicKey &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT
);

if (isPushConfigured) {
    try {
        webpush.setVapidDetails(
            process.env.VAPID_SUBJECT,
            vapidPublicKey,
            process.env.VAPID_PRIVATE_KEY
        );
    } catch (error) {
        isPushConfigured = false;
        console.error('Invalid Web Push VAPID configuration:', error.message);
    }
} else {
    console.error('Web Push is disabled: set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT.');
}

export { isPushConfigured };

const DAILY_REMINDER_HOUR = 8;
const ADVISORY_LOCK_ID = 7413021;
let schedulerStarted = false;

async function sendToUser(client, userId, payload) {
    const { rows } = await client.query(
        'SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1',
        [userId]
    );
    let delivered = false;
    for (const subscription of rows) {
        try {
            await webpush.sendNotification(
                {
                    endpoint: subscription.endpoint,
                    keys: { p256dh: subscription.p256dh, auth: subscription.auth },
                },
                JSON.stringify(payload),
                { TTL: 60 * 60 * 24 }
            );
            delivered = true;
        } catch (error) {
            if (error.statusCode === 404 || error.statusCode === 410) {
                await client.query(
                    'DELETE FROM push_subscriptions WHERE endpoint = $1',
                    [subscription.endpoint]
                );
            } else {
                console.error('Web Push delivery failed:', {
                    userId,
                    statusCode: error.statusCode || null,
                });
            }
        }
    }
    return delivered;
}

async function recordDelivery(client, userId, deliveryKey) {
    await client.query(
        `INSERT INTO notification_deliveries (user_id, delivery_key)
         VALUES ($1, $2)
         ON CONFLICT (user_id, delivery_key) DO NOTHING`,
        [userId, deliveryKey]
    );
}

async function sendTaskReminders(client) {
    const { rows } = await client.query(
        `SELECT t.id, t.user_id, t.title, t.due_at, t.reminder_minutes
         FROM tasks t
         WHERE t.status IN ('pending', 'in_progress')
           AND t.task_type NOT IN ('daily', 'weekly')
           AND t.due_at IS NOT NULL
           AND t.reminder_minutes IS NOT NULL
           AND t.reminder_minutes >= 0
           AND t.due_at - (t.reminder_minutes * INTERVAL '1 minute') <= NOW()
           AND (
               t.due_at > NOW()
               OR (t.reminder_minutes = 0 AND t.due_at >= NOW() - INTERVAL '5 minutes')
           )
           AND EXISTS (
               SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = t.user_id
           )
           AND NOT EXISTS (
               SELECT 1
               FROM notification_deliveries nd
               WHERE nd.user_id = t.user_id
                 AND nd.delivery_key = CONCAT(
                     'task:', t.id, ':',
                     FLOOR(EXTRACT(EPOCH FROM t.due_at) * 1000)::BIGINT, ':',
                     t.reminder_minutes
                 )
           )
         ORDER BY t.due_at`,
        []
    );

    for (const task of rows) {
        const reminderMinutes = Number(task.reminder_minutes);
        const dueTimestamp = new Date(task.due_at);
        const deliveryKey = `task:${task.id}:${dueTimestamp.getTime()}:${reminderMinutes}`;
        const reminderText = reminderMinutes === 0
            ? 'This task is due now.'
            : `${reminderMinutes} minute${reminderMinutes === 1 ? '' : 's'} before it is due.`;
        const delivered = await sendToUser(client, task.user_id, {
            title: 'Task reminder',
            body: `${task.title} — ${reminderText}`,
            data: { url: `tasks.html#task-${task.id}` },
        });
        if (delivered) await recordDelivery(client, task.user_id, deliveryKey);
    }
}

async function sendRecurringTaskReminders(client) {
    const { rows: tasks } = await client.query(
        `SELECT t.id, t.user_id, t.title, t.task_type, t.start_date::TEXT AS start_date,
                t.end_date::TEXT AS end_date, t.repeat_days, t.completion_dates, t.due_at,
                t.reminder_minutes, u.timezone
         FROM tasks t
         JOIN users u ON u.id = t.user_id
         WHERE t.task_type IN ('daily', 'weekly')
           AND t.status IN ('pending', 'in_progress')
           AND t.due_at IS NOT NULL
           AND t.reminder_minutes IS NOT NULL
           AND t.reminder_minutes >= 0
           AND EXISTS (
               SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = t.user_id
           )`,
        []
    );
    const now = new Date();

    for (const task of tasks) {
        const reminderMinutes = Number(task.reminder_minutes);
        if (!Number.isSafeInteger(reminderMinutes) || reminderMinutes > 525600) continue;

        let localNow;
        let dueTime;
        try {
            localNow = getLocalDateTime(task.timezone, now);
            dueTime = getLocalDateTime(task.timezone, new Date(task.due_at));
        } catch (error) {
            console.error('Skipping recurring task reminder for invalid user timezone:', {
                userId: task.user_id,
                taskId: task.id,
                message: error.message,
            });
            continue;
        }

        const baseDayOffset = Math.floor(
            (localNow.minutes + reminderMinutes - (dueTime.hour * 60 + dueTime.minute)) / 1440
        );
        const startDate = task.start_date || dueTime.date;
        for (const dayOffset of [baseDayOffset, baseDayOffset + 1]) {
            const occurrenceDate = addLocalDays(localNow.date, dayOffset);
            if (occurrenceDate < startDate) continue;
            if (task.end_date && occurrenceDate > task.end_date) continue;
            if (task.completion_dates?.includes(occurrenceDate)) continue;

            if (task.task_type === 'weekly') {
                const weekday = new Date(`${occurrenceDate}T00:00:00Z`).getUTCDay();
                if (!task.repeat_days?.includes(weekday)) continue;
            }

            const dueAt = localDateTimeToUtc(
                occurrenceDate,
                dueTime.hour,
                dueTime.minute,
                task.timezone
            );
            if (!dueAt) continue;

            const reminderAt = dueAt.getTime() - reminderMinutes * 60_000;
            if (now.getTime() < reminderAt || now.getTime() > reminderAt + 5 * 60_000) continue;

            const deliveryKey = `task:${task.id}:${occurrenceDate}:${reminderMinutes}`;
            const { rowCount: alreadySent } = await client.query(
                `SELECT 1 FROM notification_deliveries
                 WHERE user_id = $1 AND delivery_key = $2`,
                [task.user_id, deliveryKey]
            );
            if (alreadySent) continue;

            const reminderText = reminderMinutes === 0
                ? 'This task is due now.'
                : `${reminderMinutes} minute${reminderMinutes === 1 ? '' : 's'} before it is due.`;
            const delivered = await sendToUser(client, task.user_id, {
                title: 'Task reminder',
                body: `${task.title} — ${reminderText}`,
                data: { url: `tasks.html#task-${task.id}` },
            });
            if (delivered) await recordDelivery(client, task.user_id, deliveryKey);
            break;
        }
    }
}

async function sendDateOnlyTaskReminders(client) {
    const { rows: tasks } = await client.query(
        `SELECT t.id, t.user_id, t.title,
                (CASE WHEN t.task_type = 'progressive' THEN t.end_date ELSE t.scheduled_date END)::TEXT AS reminder_date,
                t.reminder_minutes, u.timezone
         FROM tasks t
         JOIN users u ON u.id = t.user_id
         WHERE t.task_type IN ('one_time', 'progressive')
           AND t.status IN ('pending', 'in_progress')
           AND t.due_at IS NULL
           AND t.reminder_minutes IS NOT NULL
           AND t.reminder_minutes >= 0
           AND (
               (t.task_type = 'progressive' AND t.end_date IS NOT NULL)
               OR (t.task_type = 'one_time' AND t.scheduled_date IS NOT NULL)
           )
           AND EXISTS (
               SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = t.user_id
           )`,
        []
    );
    const now = new Date();

    for (const task of tasks) {
        const reminderMinutes = Number(task.reminder_minutes);
        if (!Number.isSafeInteger(reminderMinutes) || reminderMinutes > 525600) continue;

        let dueAt;
        try {
            dueAt = localDateTimeToUtc(
                task.reminder_date,
                DAILY_REMINDER_HOUR,
                0,
                task.timezone
            );
        } catch (error) {
            console.error('Skipping date-only task reminder for invalid user timezone:', {
                userId: task.user_id,
                taskId: task.id,
                message: error.message,
            });
            continue;
        }
        if (!dueAt) continue;

        const reminderAt = dueAt.getTime() - reminderMinutes * 60_000;
        if (now.getTime() < reminderAt || now.getTime() > reminderAt + 5 * 60_000) continue;

        const deliveryKey = `task:${task.id}:date:${task.reminder_date}:${reminderMinutes}`;
        const { rowCount: alreadySent } = await client.query(
            `SELECT 1 FROM notification_deliveries
             WHERE user_id = $1 AND delivery_key = $2`,
            [task.user_id, deliveryKey]
        );
        if (alreadySent) continue;

        const reminderText = reminderMinutes === 0
            ? 'This task is due today.'
            : `${reminderMinutes} minute${reminderMinutes === 1 ? '' : 's'} before it is due.`;
        const delivered = await sendToUser(client, task.user_id, {
            title: 'Task reminder',
            body: `${task.title} — ${reminderText}`,
            data: { url: `tasks.html#task-${task.id}` },
        });
        if (delivered) await recordDelivery(client, task.user_id, deliveryKey);
    }
}

async function sendDailySummaries(client) {
    const { rows: users } = await client.query(
        `SELECT DISTINCT u.id, u.timezone
         FROM users u
         JOIN push_subscriptions ps ON ps.user_id = u.id`
    );
    const now = new Date();

    for (const user of users) {
        let localTime;
        try {
            localTime = getLocalDateTime(user.timezone, now);
        } catch (error) {
            console.error('Skipping daily notification for invalid user timezone:', {
                userId: user.id,
                message: error.message,
            });
            continue;
        }
        if (localTime.minutes < DAILY_REMINDER_HOUR * 60) continue;

        const deliveryKey = `daily:${localTime.date}`;
        const { rowCount: alreadySent } = await client.query(
            `SELECT 1 FROM notification_deliveries
             WHERE user_id = $1 AND delivery_key = $2`,
            [user.id, deliveryKey]
        );
        if (alreadySent) continue;

        const { rows: tasks } = await client.query(
            `SELECT t.id, t.title
             FROM tasks t
             WHERE t.user_id = $1
               AND t.status IN ('pending', 'in_progress')
               AND (
                   t.task_type NOT IN ('daily', 'weekly')
                   OR NOT ($2::TEXT = ANY(t.completion_dates))
               )
               AND (
                   (
                       t.task_type NOT IN ('daily', 'weekly')
                       AND (
                           t.scheduled_date = $2::date
                           OR (t.due_at AT TIME ZONE $3)::date = $2::date
                           OR t.end_date = $2::date
                       )
                   )
                   OR (
                       t.task_type = 'daily'
                       AND (t.start_date IS NULL OR t.start_date <= $2::date)
                       AND (t.end_date IS NULL OR t.end_date >= $2::date)
                   )
                   OR (
                       t.task_type = 'weekly'
                       AND (t.start_date IS NULL OR t.start_date <= $2::date)
                       AND (t.end_date IS NULL OR t.end_date >= $2::date)
                       AND EXTRACT(DOW FROM $2::date)::INTEGER = ANY(t.repeat_days)
                   )
               )
             ORDER BY CASE t.priority
                          WHEN 'high' THEN 0
                          WHEN 'medium' THEN 1
                          ELSE 2
                      END,
                      t.due_at NULLS LAST,
                      t.id
             LIMIT 100`,
            [user.id, localTime.date, user.timezone]
        );
        if (!tasks.length) continue;

        const firstTaskTitle = tasks[0].title.slice(0, 100);
        const body = tasks.length === 1
            ? `${firstTaskTitle} is scheduled for today.`
            : `${tasks.length} tasks today. Start with: ${firstTaskTitle}.`;
        const delivered = await sendToUser(client, user.id, {
            title: "Today's tasks",
            body,
            data: { url: 'tasks.html' },
        });
        if (delivered) await recordDelivery(client, user.id, deliveryKey);
    }
}

async function runNotificationScheduler() {
    const client = await pool.connect();
    let lockAcquired = false;
    try {
        const { rows } = await client.query(
            'SELECT pg_try_advisory_lock($1::BIGINT) AS locked',
            [ADVISORY_LOCK_ID]
        );
        lockAcquired = rows[0]?.locked === true;
        if (!lockAcquired) return;
        await sendTaskReminders(client);
        await sendRecurringTaskReminders(client);
        await sendDateOnlyTaskReminders(client);
        await sendDailySummaries(client);
    } finally {
        if (lockAcquired) {
            try {
                await client.query('SELECT pg_advisory_unlock($1::BIGINT)', [ADVISORY_LOCK_ID]);
            } catch (error) {
                console.error('Could not release notification scheduler lock:', error);
            }
        }
        client.release();
    }
}

export async function sendTestNotification(userId) {
    if (!isPushConfigured) {
        return { configured: false, delivered: false };
    }
    const client = await pool.connect();
    try {
        const delivered = await sendToUser(client, userId, {
            title: 'Progressa test notification',
            body: 'Push notifications are working on this device.',
            tag: `progressa-test-${Date.now()}`,
            requireInteraction: true,
            data: { url: 'settings.html' },
        });
        return { configured: true, delivered };
    } finally {
        client.release();
    }
}

export function startNotificationScheduler() {
    if (schedulerStarted || !isPushConfigured) return;
    schedulerStarted = true;

    const run = () => {
        runNotificationScheduler().catch((error) => {
            console.error('Notification scheduler failed:', error);
        });
    };
    run();
    const interval = setInterval(run, 30_000);
    interval.unref();
}
