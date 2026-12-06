# Progressa API Contract

> **Base URL (Local):** `http://localhost:3000`
> **Base URL (Production):** `https://progressa-api.onrender.com`
>
> All protected routes require the header:
> ```
> Authorization: Bearer <token>
> ```
> The token is received from `/api/auth/verify-code` and stored in `localStorage` as `progressa_token`.
> Apply `db/migrations/20261129_user_preferences.sql` before using Settings and `db/migrations/20261206_in_app_notifications.sql` before using the notification center on existing databases.

---

## Table of Contents
1. [Auth Routes](#1-auth-routes)
2. [Categories](#2-categories)
3. [Tasks + Subtasks](#3-tasks--subtasks)
4. [Journals](#4-journals)
5. [Streak Pet](#5-streak-pet-kim)
6. [AI Routes](#6-ai-routes)
7. [Notifications](#7-notifications)

---

## 1. Auth Routes

### `POST /api/auth/register`
Create an account with email, password, and email verification code.

**Body:**
```json
{
  "email": "student@example.com",
  "password": "mysecretpassword",
  "code": "482910",
  "displayName": "Maria Santos"
}
```
> `displayName` is optional (defaults to the email prefix). `password` must be 6–128 characters. `code` is the 6-digit OTP received via `/api/auth/request-code`.

**Response `201` (or `200` if setting password on an existing account):**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "displayName": "Maria Santos",
    "email": "student@example.com",
    "timezone": "Asia/Manila",
    "preferredLanguage": "en",
    "theme": "light"
  }
}
```
**Errors:** `400` invalid email, password, or verification code · `409` account with password already exists

---

### `POST /api/auth/reset-password`
Reset account password using a verified email code.

**Body:**
```json
{
  "email": "student@example.com",
  "code": "482910",
  "newPassword": "mynewpassword123"
}
```
> `code` is the 6-digit OTP received via `/api/auth/request-code`. `newPassword` must be 6–128 characters.

**Response `200`:** Same shape as `/register` (`{ token, user }`).
**Errors:** `400` invalid email, code, or password · `404` account not found

---

### `POST /api/auth/login`
Log in with email and password and receive a 7-day JWT token.

**Body:**
```json
{
  "email": "student@example.com",
  "password": "mysecretpassword"
}
```
**Response `200`:** Same shape as `/register` (`{ token, user }`).
**Errors:** `400` missing fields · `401` invalid email or password · `403` email verification required

---

### `POST /api/auth/request-code`
Request a 6-digit OTP sent to the user's email.

**Body:**
```json
{ "email": "student@example.com" }
```
**Response `200`:**
```json
{ "message": "Verification code sent.", "expiresInMinutes": 10 }
```
**Errors:** `400` invalid email · `500` email send failed

---

### `POST /api/auth/verify-code`
Verify the OTP and receive a JWT token. Creates the user account on first login.

**Body:**
```json
{
  "email": "student@example.com",
  "code": "482910",
  "displayName": "Maria Santos",
  "password": "mysecretpassword"
}
```
> `displayName` is optional and used only for a new account. `password` is optional; when supplied for a new account, it is stored as a password hash. For an existing passwordless account, it can set the initial password. It never replaces an existing password.

**Response `200`:**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "user": {
    "id": 1,
    "displayName": "Maria Santos",
    "email": "student@example.com",
    "timezone": "Asia/Manila",
    "preferredLanguage": "en",
    "theme": "light"
  }
}
```
**Errors:** `400` no valid code / wrong code · `500` server error

---

### `GET /api/auth/me` 🔒
Get the currently logged-in user's profile.

**Response `200`:**
```json
{
  "user": {
    "id": 1,
    "displayName": "Maria Santos",
    "email": "student@example.com",
    "timezone": "Asia/Manila",
    "emailVerified": true,
    "preferredLanguage": "en",
    "theme": "light"
  }
}
```

---

### `PATCH /api/auth/me` 🔒
Update display name, timezone, language preference, or theme.

**Body (all fields optional):**
```json
{ "displayName": "Maria S.", "timezone": "Asia/Manila", "preferredLanguage": "fil", "theme": "dark" }
```
**Response `200`:** Updated user object (same shape as GET /me)

### `POST /api/auth/reset-password`
Reset a password after verifying a fresh six-digit code sent to the account email via `/request-code`.

**Body:** `{ "email": "student@example.com", "code": "482910", "password": "newpassword" }`

**Errors:** `400` invalid input, code, or account · `500` server error

### `GET /api/auth/avatar` 🔒
Get the signed-in user's profile image as `{ "avatarDataUrl": "data:image/jpeg;base64,..." }` (or `null`).

### `PUT /api/auth/avatar` 🔒
Save a JPEG, PNG, or WebP data URL for the signed-in user. The decoded image is limited to 200 KB.

**Body:** `{ "avatarDataUrl": "data:image/jpeg;base64,..." }`

### `DELETE /api/auth/avatar` 🔒
Remove the signed-in user's profile image.

### `DELETE /api/auth/data` 🔒
Permanently remove the signed-in user's personal progress data while keeping the account and its profile settings. This deletes AI conversations, tasks (including subtasks and schedule history), journals, verification codes, and resets streak pet progress.

### `DELETE /api/auth/account` 🔒
Permanently delete the signed-in account and all associated data. Foreign-key cascades remove its tasks, subtasks, journals, pet progress, AI conversations/messages, and schedule history; verification codes are deleted explicitly.

---

## 2. Categories

> Categories are **public** (no auth needed for GET).

### `GET /api/categories`
**Response `200`:**
```json
{
  "categories": [
    { "id": 1, "name": "Education",  "description": "...", "color_hex": "#6366F1" },
    { "id": 2, "name": "Personal",   "description": "...", "color_hex": "#EC4899" },
    { "id": 3, "name": "Savings",    "description": "...", "color_hex": "#10B981" },
    { "id": 4, "name": "Fitness",    "description": "...", "color_hex": "#F59E0B" },
    { "id": 5, "name": "Daily Routine", "description": "...", "color_hex": "#8B5CF6" },
    { "id": 6, "name": "Other",      "description": "...", "color_hex": "#64748B" }
  ]
}
```

---

## 3. Tasks + Subtasks

> All routes below require `Authorization: Bearer <token>`. Users only see **their own** tasks.

### `GET /api/tasks` 🔒
Get all tasks. Supports optional filters.

**Query params (all optional):**
| Param | Example | Description |
|---|---|---|
| `status` | `?status=pending` | `pending`, `in_progress`, `completed`, `cancelled` |
| `categoryId` | `?categoryId=1` | Filter by category |
| `date` | `?date=2026-12-01` | Tasks on a specific day |
| `month` | `?month=2026-12` | All tasks in a month (for calendar) |

**Response `200`:**
```json
{
  "tasks": [
    {
      "id": 5,
      "title": "Study for Finals",
      "description": null,
      "task_type": "one_time",
      "priority": "high",
      "difficulty": "hard",
      "status": "pending",
      "scheduled_date": "2026-12-01",
      "due_at": null,
      "estimated_minutes": 120,
      "current_progress": 0,
      "target_progress": null,
      "category_name": "Education",
      "category_color": "#6366F1",
      "subtasks": [
        { "id": 10, "title": "Read Chapter 5", "position": 0, "isCompleted": false, "completedAt": null },
        { "id": 11, "title": "Make flashcards",  "position": 1, "isCompleted": false, "completedAt": null }
      ]
    }
  ]
}
```

---

### `GET /api/tasks/:id` 🔒
Get a single task with its subtasks.

**Response `200`:** `{ "task": { ...same shape as above } }`

---

### `POST /api/tasks` 🔒
Create a new task.

**Body:**
```json
{
  "title": "Study for Finals",
  "description": "Focus on chapters 3-6",
  "categoryId": 1,
  "taskType": "one_time",
  "priority": "high",
  "difficulty": "hard",
  "scheduledDate": "2026-12-01",
  "dueAt": "2026-12-01T23:59:00+08:00",
  "estimatedMinutes": 120,
  "advanceNoticeMinutes": 30,
  "currentProgress": 0,
  "targetProgress": null,
  "daysOfWeek": [],
  "subtasks": ["Read Chapter 3", "Read Chapter 4", "Make flashcards"]
}
```
> All fields except `title` are optional.

**Response `201`:** `{ "task": { ...with subtasks[] } }`

---

### `PUT /api/tasks/:id` or `PATCH /api/tasks/:id` 🔒
Update any task fields. All body fields are optional.

**Body (any subset):**
```json
{
  "status": "completed",
  "scheduledDate": "2026-12-02",
  "changeSource": "ai_accepted",
  "reason": "Free time found on the 2nd"
}
```
> - Setting `status: "completed"` automatically sets `completed_at`.
> - Changing `scheduledDate` automatically records a row in `task_schedule_history`.
> - `changeSource` is `"manual"` (default) or `"ai_accepted"`.

**Response `200`:** `{ "task": { ...updated with subtasks[] } }`

---

### `DELETE /api/tasks/:id` 🔒
Delete a task (cascades to subtasks + schedule history).

**Response `200`:** `{ "deletedId": 5 }`

---

### `PATCH /api/subtasks/:id` (or `/api/tasks/subtasks/:id`) 🔒
Toggle a subtask's completion.

**Body:**
```json
{ "isCompleted": true }
```
**Response `200`:** `{ "subtask": { ...updated } }`

---

## 4. Journals

> All routes require `Authorization: Bearer <token>`.

### `GET /api/journals` 🔒
Get all journal entries. Pass `taskId` to return only notes associated with a task.

**Query params:**
| Param | Values | Default |
|---|---|---|
| `sort` | `newest`, `oldest`, `title` | `newest` |
| `taskId` | Positive task ID | — |

**Response `200`:**
```json
{
  "entries": [
    {
      "id": 3,
      "task_id": 12,
      "title": "A good day",
      "content": "Today I managed to finish...",
      "entry_date": "2026-11-26",
      "mood": "happy",
      "tag": "reflection",
      "created_at": "2026-11-26T10:00:00Z"
    }
  ]
}
```

---

### `GET /api/journals/:id` 🔒
Get a single entry. **Response `200`:** `{ "entry": { ... } }`

---

### `POST /api/journals` 🔒
Create a journal entry.

**Body:**
```json
{
  "title": "A good day",
  "content": "Today I managed to finish all my tasks!",
  "entryDate": "2026-11-26",
  "mood": "happy",
  "tag": "reflection",
  "taskId": 12
}
```
> `title`, `mood`, `tag`, and `taskId` are optional. `content` and `entryDate` are **required**. A supplied `taskId` must belong to the authenticated user.

**Response `201`:** `{ "entry": { ... } }`

---

### `PUT /api/journals/:id` or `PATCH /api/journals/:id` 🔒
Update a journal entry (send only fields to change). Set `taskId` to `null` to unlink it from a task.

**Body (all optional):**
```json
{ "title": "Updated title", "content": "...", "mood": "calm", "tag": "gratitude", "taskId": 12 }
```
**Response `200`:** `{ "entry": { ...updated } }`

---

### `DELETE /api/journals/:id` 🔒
**Response `200`:** `{ "deletedId": 3 }`

---

## 5. Streak Pet (Kim)

> Built by Kim in `server/routes/pet.js`. All routes require auth.

### `GET /api/pet` 🔒
Get current pet state with stage info and milestones.

**Response `200`:**
```json
{
  "petName": "Eggy",
  "petType": "default",
  "currentStreak": 7,
  "longestStreak": 7,
  "experiencePoints": 105,
  "lastActivityDate": "2026-11-26",
  "stage": 3,
  "totalStages": 5,
  "stageName": "Fluffy Bird",
  "emoji": "🐥",
  "milestones": [
    { "targetDays": 3,  "unlocked": true,  "daysLeft": 0 },
    { "targetDays": 7,  "unlocked": true,  "daysLeft": 0 },
    { "targetDays": 14, "unlocked": false, "daysLeft": 7 },
    { "targetDays": 30, "unlocked": false, "daysLeft": 23 }
  ]
}
```

---

### `POST /api/pet/activity` 🔒
Record activity (call after completing a task or saving a journal).

**Body:**
```json
{ "source": "task" }
```
> `source` is `"task"` (+15 XP) or `"journal"` (+10 XP).

**Response `200`:** Full pet object + `{ "xpAwarded": 15, "streakIncreased": true }`

---

### `PATCH /api/pet` 🔒
Rename or change pet type.

**Body (all optional):**
```json
{ "petName": "Sparky", "petType": "dragon" }
```
**Response `200`:** Full pet object.

---

## 6. AI Routes

> These routes are owned by the original AI backend. **Ragos/Oclares call these from the frontend via `fetch.js`. Nobody edits the server code.**

| Method | Route | Request Body | Response Shape |
|---|---|---|---|
| `POST` | `/api/ai/journal` | `{ userInput }` | `{ response }` |
| `POST` | `/api/ai/educ` | `{ userInput }` | `{ lessonSuggestion, topicSuggestion, additionalRecommendation }` |
| `POST` | `/api/ai/review` | `{ userInput, fileBase64?, mimeType?, previousInteractionId? }` | `{ summary, importantPoints: string[], practiceQuiz: [{ question, options, correctAnswer, explanation }], interactionId }` |
| `POST` | `/api/ai/saving` | `{ userInput }` | `{ saveGuide }` |
| `POST` | `/api/ai/schedules` | `{ userInput }` | `{ recommendedDate, reason }` *(ISO 8601 date)* |
| `POST` | `/api/ai/task` | `{ userInput }` | `{ response }` |
| `POST` | `/api/ai/chat` | `{ userInput?, fileBase64?, mimeType?, previousInteractionId? }` | `{ response, interactionId }` |
| `POST` | `/api/ai/chat-task` 🔒 | `{ userInput, previousInteractionId?, autoSave?, taskId? }` | `{ response: non-empty string, interactionId, needsClarification, taskCreated, task, taskDraft? }` |
| `POST` | `/api/ai/voice-task` 🔒 | `{ audioBase64, mimeType, userInput?, previousInteractionId?, autoSave?, voiceReply?, voiceName? }` | `{ response: non-empty string, interactionId, taskCreated, task, taskDraft?, audioBase64, audioMimeType }` |

**Multimodal / follow-up fields (for `/api/ai/review` and `/api/ai/chat`):**
```json
{
  "userInput": "Help me study for my finals",
  "fileBase64": "data:application/pdf;base64,...(optional)...",
  "mimeType": "application/pdf",
  "previousInteractionId": "int_xxx"
}
```
> Supported `mimeType` values include `application/pdf`, image MIME types (`image/png`, `image/jpeg`), and audio MIME types (`audio/webm`, `audio/wav`, `audio/mp3`). Pass `interactionId` from the previous response as `previousInteractionId` for multi-turn context.

### AI Auto-Create Task (Chat & Voice) 🔒

Both `/api/ai/chat-task` and `/api/ai/voice-task` require `Authorization: Bearer <token>` so tasks are saved directly to the logged-in user's Supabase account.

- **`POST /api/ai/chat-task`** accepts natural text (e.g. `"Remind me to review IT105 tomorrow, high priority, 3 steps"`). Resolves dates using the user's saved timezone, saves the task + subtasks automatically when `autoSave` is `true` (default), or returns `taskDraft` when `autoSave` is `false`.
- When `taskId` is supplied, the endpoint verifies that the task belongs to the authenticated user and includes its details as context for the conversation. The AI Coach page requests drafts (`autoSave: false`) so users explicitly save any suggested task.
- When a task request is too vague, the endpoint returns a clarifying response with `needsClarification: true` and does not create a task. A concise but specific request is enough; task creation does not require the user to fill out the task form.
- **`POST /api/ai/voice-task`** accepts base64-encoded audio (`audioBase64` + `mimeType`, e.g. `audio/webm` from `MediaRecorder`), optionally creates the task + subtasks, and speaks back using Gemini TTS (`audioBase64` + `audioMimeType: "audio/wav"` when `voiceReply` is `true`, default). Play on the frontend via `new Audio("data:" + audioMimeType + ";base64," + audioBase64).play()`.

---

## 7. Notifications

### `GET /api/notifications` 🔒
Return all task reminder and daily summary notifications for the signed-in user, newest first.

**Response `200`:**
```json
{
  "notifications": [
    {
      "id": "42",
      "title": "Task reminder",
      "body": "Review biology — 10 minutes before it is due.",
      "url": "tasks.html#task-12",
      "createdAt": "2026-12-06T08:00:00.000Z",
      "readAt": null
    }
  ]
}
```

### `PATCH /api/notifications/:id/read` 🔒
Mark one of the signed-in user's notifications as read.

**Response `200`:** `{ "notification": { "id": "42", "readAt": "2026-12-06T08:05:00.000Z" } }`
**Errors:** `400` invalid notification id · `404` notification not found

---

## Error Format

All errors return a consistent JSON shape:
```json
{ "error": "Human-readable error message." }
```

| Status | Meaning |
|---|---|
| `400` | Bad request / validation error |
| `401` | Not logged in / expired token |
| `404` | Resource not found |
| `409` | Conflict (e.g. duplicate email) |
| `500` | Server error |
