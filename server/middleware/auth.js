import jwt from 'jsonwebtoken';

/**
 * Express middleware that checks for a valid JWT Bearer token.
 * On success, sets req.user = { id, email } and calls next().
 * On failure, returns 401 JSON error.
 */
export function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Please log in first.' });
    }

    const token = authHeader.slice(7); // Remove "Bearer " prefix

    try {
        const payload = jwt.verify(token, process.env.JWT_SECRET);
        req.user = { id: payload.userId, email: payload.email };
        next();
    } catch {
        return res.status(401).json({ error: 'Session expired. Please log in again.' });
    }
}
