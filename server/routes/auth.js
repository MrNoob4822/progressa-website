import { Router } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import pool from '../db.js';
import { sendVerificationCodeEmail } from '../utils/email.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

function normalizeValidEmail(raw) {
    const email = typeof raw === 'string' ? raw.toLowerCase().trim() : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return null;
    }
    return email;
}

function hashPassword(password) {
    return new Promise((resolve, reject) => {
        const salt = crypto.randomBytes(16).toString('hex');
        crypto.scrypt(password, salt, 64, (err, derivedKey) => {
            if (err) return reject(err);
            resolve(`${salt}:${derivedKey.toString('hex')}`);
        });
    });
}

function verifyPassword(password, storedHash) {
    return new Promise((resolve, reject) => {
        if (!storedHash || !storedHash.includes(':')) return resolve(false);
        const [salt, keyHex] = storedHash.split(':');
        const keyBuffer = Buffer.from(keyHex, 'hex');
        crypto.scrypt(password, salt, 64, (err, derivedKey) => {
            if (err) return reject(err);
            if (keyBuffer.length !== derivedKey.length) return resolve(false);
            resolve(crypto.timingSafeEqual(keyBuffer, derivedKey));
        });
    });
}

function issueAuthPayload(user) {
    const token = jwt.sign(
        { userId: user.id, email: user.email },
        process.env.JWT_SECRET,
        { expiresIn: '7d' }
    );
    return {
        token,
        user: {
            id:          user.id,
            displayName: user.display_name,
            email:       user.email,
            timezone:    user.timezone,
            preferredLanguage: user.preferred_language || 'en',
            theme:       user.theme || 'light',
        },
    };
}

async function verifyAndConsumeCode(email, code) {
    if ((typeof code !== 'string' && typeof code !== 'number') || !String(code).trim()) {
        return { ok: false, status: 400, error: 'Verification code is required.' };
    }

    const submittedHash = crypto.createHash('sha256').update(String(code).trim()).digest('hex');

    const { rows: codeRows } = await pool.query(
        `SELECT * FROM email_verification_codes
         WHERE email = $1
           AND consumed_at IS NULL
           AND expires_at > NOW()
           AND attempts < 5
         ORDER BY created_at DESC
         LIMIT 1`,
        [email]
    );

    if (codeRows.length === 0) {
        return { ok: false, status: 400, error: 'No valid verification code found. Please request a new one.' };
    }

    const record = codeRows[0];

    if (record.code_hash !== submittedHash) {
        await pool.query(
            `UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = $1`,
            [record.id]
        );
        const remaining = 4 - record.attempts;
        return {
            ok: false,
            status: 400,
            error: `Invalid code. ${remaining > 0 ? remaining + ' attempt(s) remaining.' : 'Please request a new code.'}`,
        };
    }

    await pool.query(
        `UPDATE email_verification_codes SET consumed_at = NOW() WHERE id = $1`,
        [record.id]
    );

    return { ok: true, record };
}

router.post('/register', async (req, res) => {
    try {
        const body = req.body || {};
        const email = normalizeValidEmail(body.email);
        if (!email) {
            return res.status(400).json({ error: 'Invalid email address.' });
        }

        const password = body.password;
        if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
            return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        }

        if (body.code) {
            const verification = await verifyAndConsumeCode(email, body.code);
            if (!verification.ok) {
                return res.status(verification.status).json({ error: verification.error });
            }
        }

        const { rows: existing } = await pool.query(
            'SELECT * FROM users WHERE email = $1',
            [email]
        );

        if (existing.length > 0 && existing[0].password_hash) {
            return res.status(409).json({ error: 'An account with this email already exists.' });
        }

        const rawName = typeof body.displayName === 'string' ? body.displayName.trim() : '';
        const name = (rawName || email.split('@')[0]).slice(0, 100);
        const passwordHash = await hashPassword(password);

        let user;
        let statusCode = 201;

        if (existing.length > 0) {
            const current = existing[0];
            const updatedName = rawName ? name : current.display_name;
            const { rows: updated } = await pool.query(
                `UPDATE users
                 SET password_hash = $1, display_name = $2, email_verified = TRUE, updated_at = NOW()
                 WHERE id = $3
                 RETURNING *`,
                [passwordHash, updatedName, current.id]
            );
            user = updated[0];
            statusCode = 200;
        } else {
            const { rows: created } = await pool.query(
                `INSERT INTO users (display_name, email, password_hash, email_verified)
                 VALUES ($1, $2, $3, TRUE)
                 RETURNING *`,
                [name, email, passwordHash]
            );
            user = created[0];

            await pool.query(
                `INSERT INTO user_pet_progress (user_id, pet_name)
                 VALUES ($1, 'Eggy')
                 ON CONFLICT (user_id) DO NOTHING`,
                [user.id]
            );
        }

        res.status(statusCode).json(issueAuthPayload(user));
    } catch (error) {
        console.error('POST /api/auth/register error:', error);
        res.status(500).json({ error: 'Failed to register account.' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const body = req.body || {};
        const email = normalizeValidEmail(body.email);
        const password = body.password;

        if (!email || typeof password !== 'string' || !password) {
            return res.status(400).json({ error: 'email and password are required.' });
        }

        const { rows } = await pool.query(
            'SELECT * FROM users WHERE email = $1',
            [email]
        );

        const user = rows[0];
        if (!user || !user.password_hash) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        const valid = await verifyPassword(password, user.password_hash);
        if (!valid) {
            return res.status(401).json({ error: 'Invalid email or password.' });
        }

        res.json(issueAuthPayload(user));
    } catch (error) {
        console.error('POST /api/auth/login error:', error);
        res.status(500).json({ error: 'Failed to log in.' });
    }
});

router.post('/request-code', async (req, res) => {
    try {
        const body  = req.body || {};
        const email = normalizeValidEmail(body.email);

        if (!email) {
            return res.status(400).json({ error: 'Invalid email address.' });
        }

        const code     = crypto.randomInt(100000, 1000000).toString();
        const codeHash = crypto.createHash('sha256').update(code).digest('hex');

        await pool.query(
            `INSERT INTO email_verification_codes (email, code_hash, expires_at)
             VALUES ($1, $2, NOW() + INTERVAL '10 minutes')`,
            [email, codeHash]
        );

        await sendVerificationCodeEmail(email, code);

        res.json({ message: 'Verification code sent.', expiresInMinutes: 10 });
    } catch (error) {
        console.error('POST /api/auth/request-code error:', error?.status || '', error?.text || error?.message || error);
        res.status(500).json({ error: 'Failed to send verification code.' });
    }
});

router.post('/verify-code', async (req, res) => {
    try {
        const body = req.body || {};
        const email = normalizeValidEmail(body.email);
        const { code, displayName, password } = body;

        if (!email || (typeof code !== 'string' && typeof code !== 'number') || !String(code).trim()) {
            return res.status(400).json({ error: 'email and code are required.' });
        }
        if (password !== undefined &&
            (typeof password !== 'string' || password.length < 6 || password.length > 128)) {
            return res.status(400).json({ error: 'Password must be between 6 and 128 characters.' });
        }

        const verification = await verifyAndConsumeCode(email, code);
        if (!verification.ok) {
            return res.status(verification.status).json({ error: verification.error });
        }

        let { rows: userRows } = await pool.query(
            'SELECT * FROM users WHERE email = $1',
            [email]
        );

        let user;
        if (userRows.length === 0) {
            const rawName = typeof displayName === 'string' ? displayName.trim() : '';
            const name    = (rawName || email.split('@')[0]).slice(0, 100);
            const passwordHash = password ? await hashPassword(password) : null;
            const { rows: newUser } = await pool.query(
                `INSERT INTO users (display_name, email, password_hash, email_verified)
                 VALUES ($1, $2, $3, TRUE)
                 RETURNING *`,
                [name, email, passwordHash]
            );
            user = newUser[0];

            await pool.query(
                `INSERT INTO user_pet_progress (user_id, pet_name) VALUES ($1, 'Eggy')`,
                [user.id]
            );
        } else {
            const current = userRows[0];
            const passwordHash = (!current.password_hash && password)
                ? await hashPassword(password)
                : current.password_hash;
            const { rows: updated } = await pool.query(
                `UPDATE users
                 SET email_verified = TRUE,
                     password_hash = $1,
                     updated_at = NOW()
                 WHERE id = $2
                 RETURNING *`,
                [passwordHash, current.id]
            );
            user = updated[0];
        }

        res.json(issueAuthPayload(user));
    } catch (error) {
        console.error('POST /api/auth/verify-code error:', error);
        res.status(500).json({ error: 'Failed to verify code.' });
    }
});

router.post('/reset-password', async (req, res) => {
    const body = req.body || {};
    const email = normalizeValidEmail(body.email);
    const code = typeof body.code === 'string' || typeof body.code === 'number'
        ? String(body.code).trim()
        : '';
    const password = body.newPassword || body.password;

    if (!email || !/^\d{6}$/.test(code) ||
        typeof password !== 'string' || password.length < 6 || password.length > 128) {
        return res.status(400).json({ error: 'Provide a valid email, verification code, and a 6–128 character password.' });
    }

    const client = await pool.connect();
    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;
        const { rows: codeRows } = await client.query(
            `SELECT id, code_hash, attempts
             FROM email_verification_codes
             WHERE email = $1 AND consumed_at IS NULL
               AND expires_at > NOW() AND attempts < 5
             ORDER BY created_at DESC
             LIMIT 1
             FOR UPDATE`,
            [email]
        );
        if (!codeRows.length) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(400).json({ error: 'No valid verification code found. Request a new one.' });
        }

        const record = codeRows[0];
        const submittedHash = crypto.createHash('sha256').update(code).digest('hex');
        if (record.code_hash !== submittedHash) {
            await client.query(
                'UPDATE email_verification_codes SET attempts = attempts + 1 WHERE id = $1',
                [record.id]
            );
            await client.query('COMMIT');
            transactionStarted = false;
            return res.status(400).json({ error: 'Invalid code. Please check it and try again.' });
        }

        const { rows: users } = await client.query(
            'SELECT id FROM users WHERE email = $1 AND email_verified = TRUE FOR UPDATE',
            [email]
        );
        if (!users.length) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(404).json({ error: 'No verified account exists for this email.' });
        }

        const passwordHash = await hashPassword(password);
        const { rows: updated } = await client.query(
            'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
            [passwordHash, users[0].id]
        );
        await client.query(
            'UPDATE email_verification_codes SET consumed_at = NOW() WHERE id = $1',
            [record.id]
        );
        await client.query('COMMIT');
        transactionStarted = false;
        res.json({
            ...issueAuthPayload(updated[0]),
            message: 'Password reset successfully. You can now sign in.',
        });
    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Password reset rollback error:', rollbackError);
            }
        }
        console.error('POST /api/auth/reset-password error:', error);
        res.status(500).json({ error: 'Failed to reset password.' });
    } finally {
        client.release();
    }
});

router.get('/avatar', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT avatar_data_url FROM users WHERE id = $1',
            [req.user.id]
        );
        if (!rows.length) return res.status(404).json({ error: 'User not found.' });
        res.json({ avatarDataUrl: rows[0].avatar_data_url });
    } catch (error) {
        console.error('GET /api/auth/avatar error:', error);
        res.status(500).json({ error: 'Failed to load profile image.' });
    }
});

router.put('/avatar', requireAuth, async (req, res) => {
    try {
        const avatarDataUrl = req.body?.avatarDataUrl;
        const match = typeof avatarDataUrl === 'string'
            ? avatarDataUrl.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/)
            : null;
        if (!match || match[2].length > 280000) {
            return res.status(400).json({ error: 'Upload a JPEG, PNG, or WebP image no larger than 200 KB.' });
        }

        const image = Buffer.from(match[2], 'base64');
        const mimeType = `image/${match[1]}`;
        const isJpeg = mimeType === 'image/jpeg' && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff;
        const isPng = mimeType === 'image/png' &&
            image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
        const isWebp = mimeType === 'image/webp' &&
            image.toString('ascii', 0, 4) === 'RIFF' &&
            image.toString('ascii', 8, 12) === 'WEBP';
        if (!image.length || image.length > 200 * 1024 || !(isJpeg || isPng || isWebp)) {
            return res.status(400).json({ error: 'The uploaded file is not a valid supported image.' });
        }

        await pool.query(
            'UPDATE users SET avatar_data_url = $1, updated_at = NOW() WHERE id = $2',
            [avatarDataUrl, req.user.id]
        );
        res.json({ avatarDataUrl });
    } catch (error) {
        console.error('PUT /api/auth/avatar error:', error);
        res.status(500).json({ error: 'Failed to save profile image.' });
    }
});

router.delete('/avatar', requireAuth, async (req, res) => {
    try {
        await pool.query(
            'UPDATE users SET avatar_data_url = NULL, updated_at = NOW() WHERE id = $1',
            [req.user.id]
        );
        res.json({ message: 'Profile image removed.' });
    } catch (error) {
        console.error('DELETE /api/auth/avatar error:', error);
        res.status(500).json({ error: 'Failed to remove profile image.' });
    }
});

router.delete('/data', requireAuth, async (req, res) => {
    let client;
    let transactionStarted = false;
    try {
        client = await pool.connect();
        await client.query('BEGIN');
        transactionStarted = true;
        await client.query('DELETE FROM ai_conversations WHERE user_id = $1', [req.user.id]);
        await client.query('DELETE FROM tasks WHERE user_id = $1', [req.user.id]);
        await client.query('DELETE FROM journal_entries WHERE user_id = $1', [req.user.id]);
        await client.query(
            `INSERT INTO user_pet_progress (user_id, pet_name, pet_type)
             VALUES ($1, 'Eggy', 'default')
             ON CONFLICT (user_id) DO UPDATE
             SET pet_name = 'Eggy',
                 pet_type = 'default',
                 current_streak = 0,
                 longest_streak = 0,
                 experience_points = 0,
                 last_activity_date = NULL,
                 updated_at = NOW()`,
            [req.user.id]
        );
        await client.query('DELETE FROM email_verification_codes WHERE email = $1', [req.user.email]);
        await client.query('COMMIT');
        transactionStarted = false;
        res.json({ message: 'Personal data reset. Account settings were kept.' });
    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Personal data reset rollback error:', rollbackError);
            }
        }
        console.error('DELETE /api/auth/data error:', error);
        res.status(500).json({ error: 'Failed to reset personal data.' });
    } finally {
        if (client) client.release();
    }
});

router.delete('/account', requireAuth, async (req, res) => {
    const client = await pool.connect();
    let transactionStarted = false;
    try {
        await client.query('BEGIN');
        transactionStarted = true;
        await client.query(
            'DELETE FROM email_verification_codes WHERE email = $1',
            [req.user.email]
        );
        const { rowCount } = await client.query(
            'DELETE FROM users WHERE id = $1',
            [req.user.id]
        );
        if (!rowCount) {
            await client.query('ROLLBACK');
            transactionStarted = false;
            return res.status(404).json({ error: 'Account not found.' });
        }
        await client.query('COMMIT');
        transactionStarted = false;
        res.json({ message: 'Account and associated data deleted.' });
    } catch (error) {
        if (transactionStarted) {
            try {
                await client.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Account deletion rollback error:', rollbackError);
            }
        }
        console.error('DELETE /api/auth/account error:', error);
        res.status(500).json({ error: 'Failed to delete account and associated data.' });
    } finally {
        client.release();
    }
});

//   
// GET /api/auth/me  (protected)
// Returns the currently logged-in user's profile
//   
router.get('/me', requireAuth, async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT * FROM users WHERE id = $1',
            [req.user.id]
        );

        if (rows.length === 0) return res.status(404).json({ error: 'User not found.' });

        const u = rows[0];
        res.json({
            user: {
                id:                u.id,
                displayName:       u.display_name,
                email:             u.email,
                timezone:          u.timezone,
                emailVerified:     u.email_verified,
                preferredLanguage: u.preferred_language || 'en',
                theme:             u.theme || 'light',
            },
        });
    } catch (error) {
        console.error('GET /api/auth/me error:', error);
        res.status(500).json({ error: 'Failed to fetch profile.' });
    }
});

//   
// PATCH /api/auth/me  (protected)
// Body: { displayName?, timezone?, preferredLanguage?, theme? }
//   
router.patch('/me', requireAuth, async (req, res) => {
    try {
        const { displayName, timezone, preferredLanguage, theme } = req.body || {};

        const fields = {};
        if (displayName !== undefined) {
            if (typeof displayName !== 'string' || !displayName.trim()) {
                return res.status(400).json({ error: 'displayName must be a non-empty string.' });
            }
            fields.display_name = displayName.trim().slice(0, 100);
        }
        if (timezone !== undefined) {
            if (typeof timezone !== 'string' || !timezone.trim()) {
                return res.status(400).json({ error: 'timezone must be a valid IANA timezone.' });
            }
            const cleanTz = timezone.trim();
            try {
                new Intl.DateTimeFormat(undefined, { timeZone: cleanTz });
            } catch {
                return res.status(400).json({ error: 'Invalid timezone.' });
            }
            fields.timezone = cleanTz;
        }
        if (preferredLanguage !== undefined) {
            if (!['en', 'fil'].includes(preferredLanguage)) {
                return res.status(400).json({ error: 'preferredLanguage must be en or fil.' });
            }
            fields.preferred_language = preferredLanguage;
        }
        if (theme !== undefined) {
            if (!['light', 'dark'].includes(theme)) {
                return res.status(400).json({ error: 'theme must be light or dark.' });
            }
            fields.theme = theme;
        }

        const updates = Object.entries(fields);
        if (updates.length === 0) {
            return res.status(400).json({ error: 'No fields provided to update.' });
        }

        const setClause = updates.map(([k], i) => `${k} = $${i + 1}`).join(', ');
        const values    = updates.map(([, v]) => v);

        const { rows } = await pool.query(
            `UPDATE users
             SET ${setClause}, updated_at = NOW()
             WHERE id = $${values.length + 1}
             RETURNING id, display_name, email, timezone, preferred_language, theme`,
            [...values, req.user.id]
        );

        const u = rows[0];
        res.json({
            user: {
                id:          u.id,
                displayName: u.display_name,
                email:       u.email,
                timezone:    u.timezone,
                preferredLanguage: u.preferred_language,
                theme:       u.theme,
            },
        });
    } catch (error) {
        console.error('PATCH /api/auth/me error:', error);
        res.status(500).json({ error: 'Failed to update profile.' });
    }
});

export default router;
