ALTER TABLE tasks
    ADD COLUMN IF NOT EXISTS start_date DATE,
    ADD COLUMN IF NOT EXISTS end_date DATE,
    ADD COLUMN IF NOT EXISTS reminder_minutes INTEGER,
    ADD COLUMN IF NOT EXISTS repeat_days SMALLINT[],
    ADD COLUMN IF NOT EXISTS completion_dates TEXT[] NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS progress_unit VARCHAR(40),
    ADD COLUMN IF NOT EXISTS progress_entries JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS ai_chat JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_task_type_check;

UPDATE tasks
SET task_type = 'progressive'
WHERE task_type = 'objective';

UPDATE tasks
SET task_type = 'weekly'
WHERE task_type = 'weekly_routine';

UPDATE tasks
SET repeat_days = ARRAY(
    SELECT DISTINCT (value::smallint)
    FROM unnest(regexp_split_to_array(COALESCE(days_of_week, ''), '[,; ]+')) AS value
    WHERE value ~ '^[0-6]$'
)
WHERE task_type = 'weekly' AND repeat_days IS NULL;

UPDATE tasks
SET task_type = 'one_time'
WHERE task_type NOT IN ('one_time', 'daily', 'weekly', 'progressive');

ALTER TABLE tasks DROP CONSTRAINT IF EXISTS tasks_task_type_check;
ALTER TABLE tasks ADD CONSTRAINT tasks_task_type_check
    CHECK (task_type IN ('one_time', 'daily', 'weekly', 'progressive'));
