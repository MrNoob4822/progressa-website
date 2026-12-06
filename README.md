# progressa-appdev

## Task notifications

Task reminders and the daily task summary use Web Push. To enable them:

1. Apply `db/migrations/20261130_push_notifications.sql` to the existing PostgreSQL database. Fresh databases created from `db/schema.sql` already include these tables.
2. Generate VAPID keys with `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` on the API server. Use a `mailto:` subject you control; keep the private key secret.
3. Serve the client over HTTPS, deploy the updated API, and keep the API process running. Users then enable notifications from Settings and grant browser permission.

The scheduler checks every 30 seconds. Per-task reminders use the selected due time and reminder offset; date-only deadlines use 8:00 AM local time. Daily summaries list tasks due that day, including active recurring tasks, and are sent after 8:00 AM local time. If the API host sleeps or is unavailable, delivery may be delayed until it wakes. Push notifications cannot be tested from a `file://` page.

