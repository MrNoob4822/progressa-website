ALTER TABLE users
    ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(5) NOT NULL DEFAULT 'en',
    ADD COLUMN IF NOT EXISTS theme VARCHAR(5) NOT NULL DEFAULT 'light',
    ADD COLUMN IF NOT EXISTS avatar_data_url TEXT;

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_preferred_language_check,
    ADD CONSTRAINT users_preferred_language_check
        CHECK (preferred_language IN ('en', 'fil'));

ALTER TABLE users
    DROP CONSTRAINT IF EXISTS users_theme_check,
    ADD CONSTRAINT users_theme_check
        CHECK (theme IN ('light', 'dark'));
