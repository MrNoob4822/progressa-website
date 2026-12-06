ALTER TABLE journal_entries
    ADD COLUMN IF NOT EXISTS task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_journal_task_entry_date
    ON journal_entries(task_id, entry_date DESC, created_at DESC);
