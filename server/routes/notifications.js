import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import { isPushConfigured, sendTestNotification, vapidPublicKey } from '../notifications.js';

const router = Router();
const TEST_NOTIFICATION_EMAIL = 'wamport02@gmail.com';
const supportedPushHosts = [
    'fcm.googleapis.com',
    'updates.push.services.mozilla.com',
    'push.services.mozilla.com',
    'web.push.apple.com',
    'push.apple.com',
];

function isSupportedPushEndpoint(endpoint) {
    try {
        const url = new URL(endpoint);
        const host = url.hostname.toLowerCase();
        return url.protocol === 'https:' &&
            !url.username &&
            !url.password &&
            (!url.port || url.port === '443') &&
            (supportedPushHosts.includes(host) || host.endsWith('.notify.windows.com'));
    } catch {
        return false;
    }
}

function isValidTimezone(timezone) {
    if (typeof timezone !== 'string' || !timezone.trim()) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone: timezone.trim() });
        return true;
    } catch {
        return false;
    }
}

router.get('/', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT id, title, body, url, created_at, read_at
             FROM app_notifications
             WHERE user_id = $1
             ORDER BY created_at DESC, id DESC`,
            [req.user.id]
        );
        res.json({
            notifications: rows.map((row) => ({
                id: String(row.id),
                title: row.title,
                body: row.body,
                url: row.url,
                createdAt: row.created_at,
                readAt: row.read_at,
            })),
        });
    } catch (error) {
        console.error('GET /api/notifications error:', error);
        res.status(500).json({ error: 'Failed to load notifications.' });
    }
});

router.patch('/:notificationId/read', requireAuth, async (req, res) => {
    const { notificationId } = req.params;
    if (!/^[1-9]\d{0,18}$/.test(notificationId) ||
        (notificationId.length === 19 && notificationId > '9223372036854775807')) {
        return res.status(400).json({ error: 'Provide a valid notification id.' });
    }

    try {
        const { rows } = await pool.query(
            `UPDATE app_notifications
             SET read_at = COALESCE(read_at, NOW())
             WHERE id = $1 AND user_id = $2
             RETURNING id, read_at`,
            [notificationId, req.user.id]
        );
        if (!rows.length) {
            return res.status(404).json({ error: 'Notification not found.' });
        }
        res.json({
            notification: {
                id: String(rows[0].id),
                readAt: rows[0].read_at,
            },
        });
    } catch (error) {
        console.error('PATCH /api/notifications/:notificationId/read error:', error);
        res.status(500).json({ error: 'Failed to update notification.' });
    }
});

router.get('/public-key', (req, res) => {
    res.json({
        configured: isPushConfigured,
        publicKey: isPushConfigured ? vapidPublicKey : null,
    });
});

router.get('/subscription', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            `SELECT endpoint, created_at
             FROM push_subscriptions
             WHERE user_id = $1
             ORDER BY created_at`,
            [req.user.id]
        );
        res.json({
            subscriptions: rows.map((row) => ({
                endpoint: row.endpoint,
                createdAt: row.created_at,
            })),
        });
    } catch (error) {
        console.error('GET /api/notifications/subscription error:', error);
        res.status(500).json({ error: 'Failed to load notification settings.' });
    }
});

router.post('/subscription', requireAuth, async (req, res) => {
    if (!isPushConfigured) {
        return res.status(503).json({ error: 'Push notifications are not configured on the server.' });
    }

    const subscription = req.body?.subscription;
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;
    const timezone = req.body?.timezone;

    if (typeof endpoint !== 'string' || !isSupportedPushEndpoint(endpoint)) {
        return res.status(400).json({ error: 'The browser returned an unsupported push endpoint.' });
    }
    if (typeof p256dh !== 'string' || !/^[A-Za-z0-9_-]{80,100}$/.test(p256dh) ||
        typeof auth !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(auth)) {
        return res.status(400).json({ error: 'The browser returned invalid push subscription keys.' });
    }
    if (!isValidTimezone(timezone)) {
        return res.status(400).json({ error: 'Provide a valid IANA timezone.' });
    }

    const client = await pool.connect();
    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;
        const { rowCount } = await client.query(
            'UPDATE users SET timezone = $1, updated_at = NOW() WHERE id = $2',
            [timezone.trim(), req.user.id]
        );
        if (!rowCount) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(404).json({ error: 'User not found.' });
        }

        await client.query(
            `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (endpoint) DO UPDATE
             SET user_id = EXCLUDED.user_id,
                 p256dh = EXCLUDED.p256dh,
                 auth = EXCLUDED.auth,
                 updated_at = NOW()`,
            [req.user.id, endpoint, p256dh, auth]
        );
        await client.query('COMMIT');
        transactionStarted = false;
        res.status(201).json({ enabled: true, dailyReminderTime: '08:00' });
    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Notification subscription rollback error:', rollbackError);
            }
        }
        console.error('POST /api/notifications/subscription error:', error);
        res.status(500).json({ error: 'Failed to enable notifications.' });
    } finally {
        client.release();
    }
});

router.delete('/subscription', requireAuth, async (req, res) => {
    const endpoint = req.body?.endpoint;
    if (typeof endpoint !== 'string' || !isSupportedPushEndpoint(endpoint)) {
        return res.status(400).json({ error: 'Provide a valid push endpoint to remove.' });
    }

    try {
        await pool.query(
            'DELETE FROM push_subscriptions WHERE user_id = $1 AND endpoint = $2',
            [req.user.id, endpoint]
        );
        res.json({ enabled: false });
    } catch (error) {
        console.error('DELETE /api/notifications/subscription error:', error);
        res.status(500).json({ error: 'Failed to disable notifications.' });
    }
});

router.post('/test', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT email FROM users WHERE id = $1',
            [req.user.id]
        );
        const email = String(rows[0]?.email || req.user.email || '').trim().toLowerCase();
        if (email !== TEST_NOTIFICATION_EMAIL) {
            return res.status(403).json({
                error: 'Test notifications are only enabled for the wamport02 test account.',
            });
        }

        const result = await sendTestNotification(req.user.id);
        if (!result.configured) {
            return res.status(503).json({ error: 'Push notifications are not configured on the server.' });
        }
        if (!result.delivered) {
            return res.status(400).json({
                error: 'No active push subscription delivered. Enable notifications on this device first.',
            });
        }
        res.json({ ok: true, message: 'Test notification sent.' });
    } catch (error) {
        console.error('POST /api/notifications/test error:', error);
        res.status(500).json({ error: 'Failed to send test notification.' });
    }
});

export default router;
