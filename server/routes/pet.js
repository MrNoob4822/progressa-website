import express from 'express';
import pool from '../db.js';
import { requireAuth } from '../middleware/auth.js';
import {
  getTodayInTimezone,
  evaluateStreakOnRead,
  calculateStreakOnActivity,
  getPetStageInfo,
  getMilestones,
  normalizeDateString,
} from '../streakPet.js';

const router = express.Router();

const XP_BY_SOURCE = {
  task: 15,
  journal: 10,
};

const PET_SELECT_COLUMNS = `
  user_id,
  pet_name,
  pet_type,
  current_streak,
  longest_streak,
  experience_points,
  TO_CHAR(last_activity_date, 'YYYY-MM-DD') AS last_activity_date,
  created_at,
  updated_at
`;

function formatPetResponse(row) {
  const currentStreak = Number(row.current_streak) || 0;
  const stageInfo = getPetStageInfo(currentStreak);

  return {
    petName: row.pet_name,
    petType: row.pet_type,
    currentStreak,
    longestStreak: Number(row.longest_streak) || 0,
    experiencePoints: Number(row.experience_points) || 0,
    lastActivityDate: normalizeDateString(row.last_activity_date),
    ...stageInfo,
    milestones: getMilestones(currentStreak),
  };
}

async function getUserAndPetRow(userId) {
  const userResult = await pool.query(
    'SELECT timezone FROM users WHERE id = $1',
    [userId]
  );
  if (userResult.rows.length === 0) {
    return null;
  }

  const timezone = userResult.rows[0].timezone || 'Asia/Manila';

  let petResult = await pool.query(
    `SELECT ${PET_SELECT_COLUMNS} FROM user_pet_progress WHERE user_id = $1`,
    [userId]
  );

  if (petResult.rows.length === 0) {
    petResult = await pool.query(
      `INSERT INTO user_pet_progress (user_id, pet_name)
       VALUES ($1, 'Eggy')
       ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW()
       RETURNING ${PET_SELECT_COLUMNS}`,
      [userId]
    );
  }

  return { timezone, petRow: petResult.rows[0] };
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const data = await getUserAndPetRow(req.user.id);
    if (!data) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const { timezone, petRow } = data;
    const todayStr = getTodayInTimezone(timezone);

    const evaluatedStreak = evaluateStreakOnRead(
      petRow.current_streak,
      petRow.last_activity_date,
      todayStr
    );

    let finalRow = petRow;
    if (evaluatedStreak !== Number(petRow.current_streak)) {
      const updated = await pool.query(
        `UPDATE user_pet_progress
         SET current_streak = $1, updated_at = NOW()
         WHERE user_id = $2
         RETURNING ${PET_SELECT_COLUMNS}`,
        [evaluatedStreak, req.user.id]
      );
      finalRow = updated.rows[0];
    }

    return res.json(formatPetResponse(finalRow));
  } catch (err) {
    console.error('GET /api/pet error:', err);
    return res.status(500).json({ error: 'Failed to load streak pet.' });
  }
});

router.post('/activity', requireAuth, async (req, res) => {
  try {
    const source = req.body?.source;
    const xpAwarded = XP_BY_SOURCE[source];

    if (!xpAwarded) {
      return res.status(400).json({ error: "source must be 'task' or 'journal'." });
    }

    const data = await getUserAndPetRow(req.user.id);
    if (!data) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const { timezone, petRow } = data;
    const todayStr = getTodayInTimezone(timezone);

    const prevEffectiveStreak = evaluateStreakOnRead(
      petRow.current_streak,
      petRow.last_activity_date,
      todayStr
    );

    const next = calculateStreakOnActivity(
      {
        currentStreak: petRow.current_streak,
        longestStreak: petRow.longest_streak,
        experiencePoints: petRow.experience_points,
        lastActivityDate: petRow.last_activity_date,
      },
      todayStr,
      xpAwarded
    );

    const updated = await pool.query(
      `UPDATE user_pet_progress
       SET current_streak = $1,
           longest_streak = $2,
           experience_points = $3,
           last_activity_date = $4,
           updated_at = NOW()
       WHERE user_id = $5
       RETURNING ${PET_SELECT_COLUMNS}`,
      [
        next.currentStreak,
        next.longestStreak,
        next.experiencePoints,
        next.lastActivityDate,
        req.user.id,
      ]
    );

    const streakIncreased =
      normalizeDateString(petRow.last_activity_date) !== todayStr &&
      next.currentStreak > prevEffectiveStreak;

    return res.json({
      ...formatPetResponse(updated.rows[0]),
      xpAwarded,
      streakIncreased,
    });
  } catch (err) {
    console.error('POST /api/pet/activity error:', err);
    return res.status(500).json({ error: 'Failed to record pet activity.' });
  }
});

router.patch('/', requireAuth, async (req, res) => {
  try {
    const { petName, petType } = req.body || {};

    if (petName === undefined && petType === undefined) {
      return res.status(400).json({ error: 'Provide petName or petType to update.' });
    }

    let cleanName = null;
    if (petName !== undefined) {
      cleanName = String(petName).trim();
      if (!cleanName || cleanName.length > 80) {
        return res.status(400).json({ error: 'petName must be between 1 and 80 characters.' });
      }
    }

    let cleanType = null;
    if (petType !== undefined) {
      cleanType = String(petType).trim();
      if (!cleanType || cleanType.length > 40) {
        return res.status(400).json({ error: 'petType must be between 1 and 40 characters.' });
      }
    }

    const data = await getUserAndPetRow(req.user.id);
    if (!data) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const updated = await pool.query(
      `UPDATE user_pet_progress
       SET pet_name = COALESCE($1, pet_name),
           pet_type = COALESCE($2, pet_type),
           updated_at = NOW()
       WHERE user_id = $3
       RETURNING ${PET_SELECT_COLUMNS}`,
      [cleanName, cleanType, req.user.id]
    );

    return res.json(formatPetResponse(updated.rows[0]));
  } catch (err) {
    console.error('PATCH /api/pet error:', err);
    return res.status(500).json({ error: 'Failed to update pet.' });
  }
});

export default router;