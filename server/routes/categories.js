import { Router } from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

// GET /api/categories
router.get('/', async (req, res) => {
    try {
        const { rows } = await pool.query(
            'SELECT id, name, description, color_hex FROM categories ORDER BY id'
        );
        res.json({ categories: rows });
    } catch (error) {
        console.error('GET /api/categories error:', error);
        res.status(500).json({ error: 'Failed to fetch categories.' });
    }
});

router.post('/', async (req, res) => {
    try {
        const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
        if (!name) return res.status(400).json({ error: 'Category name is required.' });
        const existing = await pool.query('SELECT id, name, description, color_hex FROM categories WHERE LOWER(name) = LOWER($1)', [name]);
        if (existing.rows.length) return res.status(200).json({ category: existing.rows[0] });
        const { rows } = await pool.query(
            'INSERT INTO categories (name) VALUES ($1) RETURNING id, name, description, color_hex',
            [name]
        );
        res.status(201).json({ category: rows[0] });
    } catch (error) {
        console.error('POST /api/categories error:', error);
        res.status(500).json({ error: 'Failed to create category.' });
    }
});

export default router;
