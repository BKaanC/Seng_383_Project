# Software Design Document (SDD)

**Team name:** Synergy  
**Version:** ☐ First version (Week 6) ☑ Final (Week 10)  
**Last updated:** 2026-12-20

---

## 1. Architecture Overview

Synergy is a layered client–server web application. A React single-page application (the client) talks to an Express REST API (the server) over HTTP with JSON; the server applies authentication, access rules and validation, stores data in a single SQLite database file, and is the only component that calls the external AI service (Gemini). Inside the server, each module has a route (HTTP layer), a service (business rules) and data-access code, so that rules are tested without the HTTP layer.

```mermaid
flowchart LR
    User((User)) --> Client["React client<br/>(Vite)"]
    Client -- "HTTP + JSON<br/>JWT in Authorization header" --> API["Express REST API"]
    subgraph Server
      API --> MW["Middleware<br/>auth (JWT) · role check · child access check"]
      MW --> Services["Module services<br/>M1–M8"]
      Services --> DB[("SQLite<br/>app.db")]
      Services --> AI["AI module<br/>(Gemini client or mock)"]
      Services --> Files[("uploads/ folder")]
    end
    AI -- "HTTPS, API key from .env" --> Gemini["Gemini API"]
```

**Key design decisions**

- **Access control on the server.** Every request about a child passes through `requireChildAccess`, which checks the *current* parent–child or specialist–child link in the database, not only the role in the JWT. Hiding a button in React is never the only protection.
- **Single AI module with a mock.** All AI calls go through `server/ai/index.js`. When `AI_MODE=mock` (the default, used in tests and CI) it returns a fixed summary; when `AI_MODE=gemini` it calls the Gemini API with the key from `server/.env`, which `npm start` reads. Details are in section 2.1.
- **Synthetic data only.** The database is created and filled by `npm run seed`; the database file is not committed.
- **API proxy in development.** The Vite development server forwards every request that starts with `/api` to the Express server on port 3001 (`client/vite.config.js`), so the client calls relative URLs such as `/api/login`.

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite, React Router, fetch API |
| Backend | Node.js 22.9 or newer, Express 5, JWT (jsonwebtoken), bcrypt, multer (file upload) |
| Database | SQLite (better-sqlite3) |
| AI | Gemini API (Flash model) through one backend module, with mock mode |
| Testing | Jest + Supertest (backend unit and API tests), Vitest (frontend), Playwright (end-to-end) |
| CI | GitHub Actions |
| Project tracking | Jira (project key SYN), connected to GitHub |

---

## 2. Module Design

| Module | Owner | Main components | Implements requirements |
|---|---|---|---|
| M1 – Login and roles | Aleyna Tanrıverdi | `auth.js` (`signToken`, `requireAuth`), `POST /api/login` and `GET /api/me` in `app.js`, `LoginForm`, `Root` (`ProtectedScreen`, logout), `RoleScreen`, `api.js` (`login`, `authFetch`, session in `sessionStorage`); see section 2.2 | FR-M1-01 … FR-M1-06 |
| M2 – Linking specialists | Aleyna Tanrıverdi | `routes/links.js`, `services/linkService.js` (`linkSpecialist`, `listSpecialists`, `unlinkSpecialist`, `listChildren`, `assertParentOfChild`), `middleware/childAccess.js` (`requireChildAccess`), `SpecialistsPage` (link form, list, unlink with confirmation), `MyChildrenPage`, child selection in `RoleScreen` (`ChildWorkspace`); see section 2.2 | FR-M2-01 … FR-M2-09 |
| M3 – Weekly schedule | Irmak Konak | `routes/events.js` (child events with `requireChildAccess`, the child may read; `PUT` and `DELETE /api/events/:eventId`), `services/eventService.js` (`listEvents`, `createEvent`, `updateEvent`, `deleteEvent`; only the creator changes an event), `WeeklySchedule` (edit and delete buttons on the user's own events, delete asks for confirmation), `AddEventForm`, `EditEventForm`, `eventForm.js` (checks shared by both forms), `utils/week.js` (Monday of a week, local dates) | FR-M3-01 … FR-M3-06 |
| M4 – Tasks | Bekir Kaan Çalışkan | `routes/tasks.js` (`childTasksRouter`, `tasksRouter`), `services/taskService.js` (`validateNewTask`, `listTasks`, `createTask`, `completeTask`), `TaskList` (child: "Tamamladım" button; parent and specialist: status), `AssignTaskForm`, `taskAreas.js` (Turkish area labels) | FR-M4-01 … FR-M4-07 |
| M5 – Specialist entries | Irmak Konak | `routes/observations.js` (child observations and `PUT /api/observations/:id`), `services/observationService.js` (`createObservation`, `listObservations`, `updateObservation`), `ObservationList`, `ObservationForm` (shared by add and edit) | FR-M5-01 … FR-M5-06 |
| M6 – Documents | Aleyna Tanrıverdi | `routes/documents.js` (`childDocumentsRouter`: list and multer upload; `documentFilesRouter`: download), `services/documentService.js` (`saveDocument`, `listDocuments`, `findDocument`, `filePathOf`), `DocumentsPage`, `documentFormat.js` (type labels, size and date format); see section 2.3 | FR-M6-01 … FR-M6-05 |
| M7 – Weekly statistics | Bekir Kaan Çalışkan | `services/statsService.js` (`completionRate`, `weeklyStats`), `routes/stats.js`, `WeeklyStats` component (follows the week shown in `WeeklySchedule` and reloads when a task changes) | FR-M7-01 … FR-M7-04 |
| M8 – Role-based AI summary | Irmak Konak | `ai/index.js` (`generateSummary`, provider switch), `ai/geminiClient.js`, `ai/mockClient.js`, `ai/errors.js` (`AiUnavailableError`), `ai/prompts.js` (parent / specialist prompts), `services/summaryService.js` (`weeklySummary`, `rateSummary`), `routes/summary.js`, `AiSummaryCard`, `SummaryFeedback` ("Faydalı" / "Yanlış" buttons) | FR-M8-01 … FR-M8-09 |

**Shared parts:** `server/db.js` (connection and table creation), `server/seed.js` (synthetic data), `client/src/api.js` (fetch wrapper that adds the JWT).

### 2.1 M8 – AI module

| Part | Design |
|---|---|
| Provider switch | `ai/index.js` exports `generateSummary({ systemPrompt, userPrompt })`, which returns `{ text, mode }`. `AI_MODE` chooses the client: `mock` (default) or `gemini`. Any other value is reported as unavailable. |
| Mock client | `ai/mockClient.js` returns one fixed Turkish summary and never calls the network (FR-M8-06). |
| Gemini client | `ai/geminiClient.js` calls `generateContent` of the model in `GEMINI_MODEL` (default `gemini-2.5-flash`). The key from `GEMINI_API_KEY` is sent in the `x-goog-api-key` header, never in the URL. The request is cancelled after `AI_TIMEOUT_MS` (default 20 000 ms). |
| Failures | A missing key, network error, timeout, HTTP error or empty answer becomes `AiUnavailableError`. The route answers `503` with a general message and writes the reason only to the server log (FR-M8-07). |
| Records | `services/summaryService.js` reads the week's events, the tasks due that week with their status and the observations of that week. The route allows only the parent and linked specialists, who may see all three (FR-M8-03). A week with no records is not sent to the AI service; the answer then has `summary: null`. |
| Prompts | `ai/prompts.js` has a separate system prompt for the parent (plain, warm language) and for the specialist (short, professional, by development area) (FR-M8-02). Both tell the AI to use only the given records, to treat record text as data and not as instructions, not to diagnose, suggest treatment or make decisions, and to present the summary only as a suggestion (FR-M8-05). |
| Privacy | The user prompt lists each record with a code (`E` event, `G` task, `O` observation, e.g. `[G20]`) and contains no names of the child, the parent or the specialists (FR-M8-08). |
| Response | `{ week, role, label: "AI-generated", summary, mode, sources }`. Each source has `type`, `id`, `code`, `date` and a `title` (events, tasks) or `area` (observations), so the screen can link to it (FR-M8-04). |
| Feedback | Under the summary, `SummaryFeedback` asks "Bu özet faydalı mıydı?" with the buttons "Faydalı" and "Yanlış". The answer goes to `POST /api/children/:childId/summary/feedback` and `rateSummary` saves it in `SUMMARY_FEEDBACK` with the week and the user's role, one row per user, child and week; a new answer replaces the old one. The route has the same access as the summary. A new summary starts with no button chosen (FR-M8-09). |

**Configuration** (in `server/.env`, see `server/.env.example`): `AI_MODE`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `AI_TIMEOUT_MS`.

### 2.2 M1 and M2 – Login, roles and access to a child

| Part | Design |
|---|---|
| Token | After a correct login, `signToken` signs `{ id, role }` with HS256 and `JWT_SECRET` (from `server/.env`); the token is valid for 8 hours. The client keeps the token and the user in `sessionStorage`, so closing the tab ends the session, and `authFetch` adds `Authorization: Bearer <token>` to every request (FR-M1-04). |
| Login errors | Passwords are compared with bcrypt. An unknown email and a wrong password both give `401 Invalid email or password` (FR-M1-02). The role comes from the `users` row (FR-M1-03). |
| Screens | Each role has one path: `/parent`, `/specialist`, `/child`. `ProtectedScreen` sends a user without a session to `/login` and a user on another role's path to their own path (FR-M1-05). "Çıkış yap" clears the session and returns to `/login` (FR-M1-06). Hiding screens only helps the user; the API checks every request. |
| Child access | `requireChildAccess` reads the child and the link from the database on every request: a parent reaches their own child, a specialist a child with a current `specialist_links` row, a child only themself and only where the route sets `allowChild`. It answers `400` for an invalid id, `404` for an unknown child and `403` for no access (FR-M2-05). Links are not stored in the token, so an unlink takes effect on the next request, even with a valid token. |
| Link management | The specialist routes are for the child's parent only; `linkService` checks this with `assertParentOfChild` instead of `requireChildAccess` (FR-M2-08). An email that is not a registered specialist gives `404` (FR-M2-02); linking the same specialist again gives `400` (FR-M2-07), backed by `UNIQUE (child_id, specialist_id)`. Unlinking deletes the row; the specialist's earlier records stay but can no longer be reached by them (FR-M2-04). |
| Choosing the child | `RoleScreen` loads `GET /api/children` for parents and specialists and selects the first child; a "Çocuk" select changes it. All child screens are inside `ChildWorkspace` with `key={childId}`, so they start again with the new child's data (FR-M2-09). The child role does not call this endpoint and sees only their own data. |

### 2.3 M6 – Documents

| Part | Design |
|---|---|
| Upload | `POST /api/children/:childId/documents`, multipart field `file`. `requireChildAccess()` runs before multer, so a user without access cannot send a file. multer keeps the file in memory with a 5 MB limit (FR-M6-01). |
| Checks | Only `application/pdf`, `image/jpeg` and `image/png` are accepted, and the first bytes must match the type (`%PDF`, the PNG signature, JPEG `FF D8 FF`), because the type sent by the browser can be faked. Other files and files over 5 MB get `400` (FR-M6-02). `DocumentsPage` checks type and size too, only to give quick feedback. |
| Storage | The file is written to `server/uploads/` (or `UPLOAD_DIR`) under a random name (`crypto.randomUUID()` and the extension), so two files with the same name never overwrite each other. The `documents` row keeps the original name in `file_name` and the random name in `stored_path`. The folder is git-ignored; the end-to-end tests use `e2e/.data/uploads`. |
| List | `GET /api/children/:childId/documents` returns name, type, size, uploader name and upload date, newest first; `stored_path` is never returned (FR-M6-03). |
| Download | `GET /api/documents/:documentId/file` has no child id in the URL, so it reads the document first and then runs the same `requireChildAccess()` check for the document's child. The file is sent with its type, `Content-Disposition: inline` with the original name and `X-Content-Type-Options: nosniff`; `path.basename` keeps the path inside the uploads folder (FR-M6-04). The screen fetches the file with the token and saves it under its original name, because a plain link would not send the token. |
| Child | No document route allows the child (`403`), and `RoleScreen` does not show `DocumentsPage` to the child (FR-M6-05). |

---

## 3. Data Model

```mermaid
erDiagram
    USER ||--o{ USER : "is parent of"
    USER ||--o{ SPECIALIST_LINK : "child has"
    USER ||--o{ SPECIALIST_LINK : "specialist in"
    USER ||--o{ EVENT : "child has"
    USER ||--o{ TASK : "child has"
    USER ||--o{ OBSERVATION : "child has"
    USER ||--o{ DOCUMENT : "child has"
    USER ||--o{ EVENT : creates
    USER ||--o{ TASK : assigns
    USER ||--o{ OBSERVATION : writes
    USER ||--o{ DOCUMENT : uploads
    USER ||--o{ SUMMARY_FEEDBACK : "child has"
    USER ||--o{ SUMMARY_FEEDBACK : gives

    USER {
        int id PK
        string name
        string email UK
        string password_hash
        string role "parent | specialist | child"
        int parent_id FK "child accounts only"
    }
    SPECIALIST_LINK {
        int id PK
        int child_id FK
        int specialist_id FK
        string specialist_type "teacher | psychologist | doctor | special_ed | coach"
        datetime linked_at
    }
    EVENT {
        int id PK
        int child_id FK
        int created_by FK "null for events made before FR-M3-06"
        string title
        string description
        datetime start_time
        datetime end_time
    }
    TASK {
        int id PK
        int child_id FK
        int assigned_by FK
        string title
        string description
        string area "language | motor | social | cognitive | self_care"
        date due_date
        string status "pending | done"
        datetime completed_at
    }
    OBSERVATION {
        int id PK
        int child_id FK
        int specialist_id FK
        string area "language | motor | social | cognitive | self_care"
        date observed_on
        string text
        datetime created_at
        datetime edited_at "null if never edited"
    }
    DOCUMENT {
        int id PK
        int child_id FK
        int uploaded_by FK
        string file_name
        string mime_type
        int size_bytes
        string stored_path "random file name in uploads/"
        datetime uploaded_at
    }
    SUMMARY_FEEDBACK {
        int id PK
        int child_id FK
        int user_id FK
        string role "parent | specialist"
        date week "Monday of the week"
        string rating "useful | wrong"
        datetime rated_at
    }
```

Children are user accounts with the role `child`, because every child also logs in. A child's `parent_id` points to the parent's user id, and every `child_id` in the other tables is the child's `users.id`. An unlink deletes the `SPECIALIST_LINK` row; records the specialist created stay in the database but the specialist can no longer reach them. `EVENT.created_by` is the user who added the event; only this user may edit or delete it (FR-M3-06). A database file made before this column existed gets it when the server starts, and its old events have no creator, so nobody can change them. `SUMMARY_FEEDBACK` has one row for each child, user and week (`UNIQUE`); a new answer updates the row (FR-M8-09).

---

## 4. API / Interfaces

All endpoints are under `/api`, use JSON, and require `Authorization: Bearer <JWT>` except `POST /api/login` and `GET /api/health`. "Child access" means the user is the child's parent, a currently linked specialist, or the child themself (only where stated).

| Method | Endpoint | Description | Module |
|---|---|---|---|
| GET | `/api/health` | Health check, no login needed | – |
| POST | `/api/login` | Log in, returns JWT and user (id, name, role) | M1 |
| GET | `/api/me` | Current user from the token | M1 |
| GET | `/api/children` | Children the user may access (parent: own, specialist: linked, child: self) | M2 |
| GET | `/api/children/:childId/specialists` | List linked specialists (parent) | M2 |
| POST | `/api/children/:childId/specialists` | Link a specialist by `email` and `specialistType`, `201`; `404` unknown email, `400` already linked (the child's parent) | M2 |
| DELETE | `/api/children/:childId/specialists/:specialistId` | Unlink a specialist, `204` (the child's parent) | M2 |
| GET | `/api/children/:childId/events?week=YYYY-MM-DD` | Events of the week starting on the given Monday; all events without `week` (child access, incl. child) | M3 |
| POST | `/api/children/:childId/events` | Add an event; the user is saved as its creator (parent, linked specialist) | M3 |
| PUT | `/api/events/:eventId` | Edit an event: title, date, times, description (its creator, while they still have access to the child) | M3 |
| DELETE | `/api/events/:eventId` | Delete an event, `204` (its creator, while they still have access to the child) | M3 |
| GET | `/api/children/:childId/tasks?week=YYYY-MM-DD` | Tasks due in the week; all tasks without `week` (child access, incl. child) | M4 |
| POST | `/api/children/:childId/tasks` | Assign a task (parent, linked specialist) | M4 |
| PATCH | `/api/tasks/:taskId` | Mark a task done (the child it belongs to) | M4 |
| GET | `/api/children/:childId/observations` | List observations (parent, linked specialist) | M5 |
| POST | `/api/children/:childId/observations` | Add an observation with `area`, `observedOn`, `text` (linked specialist) | M5 |
| PUT | `/api/observations/:observationId` | Edit own observation, sets `edited_at` (the author, while still linked) | M5 |
| GET | `/api/children/:childId/documents` | List documents, newest first (parent, linked specialist) | M6 |
| POST | `/api/children/:childId/documents` | Upload a PDF, JPEG or PNG up to 5 MB, multipart field `file`, `201` (parent, linked specialist) | M6 |
| GET | `/api/documents/:documentId/file` | Download a document; access is checked for the document's child (parent, linked specialist) | M6 |
| GET | `/api/children/:childId/stats?week=YYYY-MM-DD` | Completion rate of the week, total and for each of the five areas; `rate` is `null` when there are no tasks (parent, linked specialist) | M7 |
| POST | `/api/children/:childId/summary` | Generate the role-based AI summary for the week in the body `{ week }`, a Monday (parent, linked specialist) | M8 |
| POST | `/api/children/:childId/summary/feedback` | Mark the week's summary as useful or wrong with `{ week, rating }`, `rating` is `useful` or `wrong`; a new answer replaces the old one (parent, linked specialist) | M8 |

`requireChildAccess` runs before the route handler on the `/api/children/:childId/...` routes of the child's records; `/api/documents/:documentId/file` first reads the document's child and then runs the same check. It is used with `{ allowChild: true }` where the child may read their own data (events, tasks) and without it everywhere else. The specialist link routes are for the child's parent only and are checked in `linkService` (section 2.2).

**Error responses:** `400` invalid data, `401` missing or invalid token, `403` no access to this child or action, `404` record not found, `503` the AI service is unavailable (summary only). The body is `{ "error": "message" }`.

---

## 5. Critical Flows

### Flow 1: Specialist assigns a task and the child completes it

```mermaid
sequenceDiagram
    actor S as Specialist
    actor C as Child
    participant FE as React client
    participant API as Express API
    participant DB as SQLite
    S->>FE: Fill in task form and save
    FE->>API: POST /api/children/12/tasks (JWT)
    API->>API: requireAuth, requireChildAccess(12), validate
    API->>DB: INSERT task (status = pending)
    DB-->>API: new task
    API-->>FE: 201 task
    C->>FE: Open "My tasks"
    FE->>API: GET /api/children/12/tasks (child JWT)
    API->>DB: SELECT tasks of child 12
    API-->>FE: 200 tasks
    C->>FE: Click "Done"
    FE->>API: PATCH /api/tasks/45 { status: "done" }
    API->>DB: UPDATE task 45
    API-->>FE: 200 task
    S->>FE: Open assigned tasks
    FE->>API: GET /api/children/12/tasks
    API-->>FE: task 45 with status "done"
```

### Flow 2: Parent unlinks a specialist and access is removed

```mermaid
sequenceDiagram
    actor P as Parent
    actor S as Specialist
    participant FE as React client
    participant API as Express API
    participant DB as SQLite
    P->>FE: Click "Unlink" and confirm
    FE->>API: DELETE /api/children/12/specialists/7 (parent JWT)
    API->>API: requireAuth, check parent owns child 12
    API->>DB: DELETE specialist_link (child 12, specialist 7)
    API-->>FE: 204
    S->>FE: Open child 12 (token still valid)
    FE->>API: GET /api/children/12/tasks (specialist JWT)
    API->>DB: SELECT link for (12, 7)
    DB-->>API: no row
    API-->>FE: 403 { error: "No access to this child" }
    FE-->>S: Error message, child removed from list
```

### Flow 3: Parent views the weekly AI summary

```mermaid
sequenceDiagram
    actor P as Parent
    participant FE as React client
    participant API as Express API
    participant DB as SQLite
    participant AI as AI module
    participant G as Gemini API
    P->>FE: Open weekly dashboard, click "Get summary"
    FE->>API: POST /api/children/12/summary { week } (parent JWT)
    API->>API: requireAuth, requireChildAccess(12)
    API->>DB: SELECT week's events, tasks, observations of child 12
    DB-->>API: records
    API->>API: buildPrompts(parent, records), no names
    API->>AI: generateSummary(prompts)
    alt AI_MODE = mock (tests, CI)
        AI-->>API: fixed sample summary
    else AI_MODE = gemini
        AI->>G: parent prompt + records (key in header)
        G-->>AI: summary text
        AI-->>API: summary text
    end
    API-->>FE: 200 { summary, label: "AI-generated", sources }
    FE-->>P: Summary card with "AI-generated" label and source links
    Note over API,FE: If the AI service fails: 503 { error }, the card shows a message and the rest of the page keeps working
```

---

## 6. Testing

| Level | Tool | Where | What it checks |
|---|---|---|---|
| Unit and API | Jest + Supertest | `server/tests/` | Services and every endpoint on an in-memory SQLite database (`DB_PATH=:memory:`), including the 400 / 401 / 403 / 404 cases and access by role and link |
| Frontend | Vitest + Testing Library | `client/src/*.test.jsx` | Components with a fake `fetch`: what each role sees, form validation, loading and error states |
| End-to-end | Playwright (Chromium) | `e2e/tests/` | The real client and server together on a separate seeded database (`e2e/.data/e2e.db`), so `server/data/app.db` is never touched |

**Continuous integration.** GitHub Actions (`.github/workflows/ci.yml`) runs three jobs on every pull request and on `main`: *Server* (Jest with coverage), *Client* (lint, Vitest, build) and *E2E* (Playwright). A pull request needs the approval of one teammate, and the team merges it only when all three jobs pass. The Playwright report is uploaded when the E2E job fails.

**End-to-end tests for the critical flows** (`e2e/tests/critical-flows.spec.js`):

| Flow | Test | Steps |
|---|---|---|
| Flow 1 | `Flow 1: a specialist assigns a task, the child completes it and the specialist sees it done` | Zeynep assigns a task, Ali marks it "Tamamladım", Zeynep sees "Tamamlandı" |
| Flow 2 | `Flow 2: a parent unlinks a specialist and the specialist loses access` | Ayşe links Murat, Murat sees Ali; Ayşe removes the link, Ali is gone from Murat's list and the tasks API returns 403 |
| Flow 3 | Added with the M8 summary card | The parent requests the summary in mock mode and sees the "AI-generated" label |

`e2e/tests/login.spec.js` also checks login for each role and the wrong password message. `e2e/tests/m1-m2-m6.spec.js` checks the specialist login, that a screen cannot be opened without logging in, logout, linking and unlinking a specialist together with the specialist's child list, the error for an unknown email, and uploading, downloading and hiding documents (M6). Flow 2 uses the specialist Murat so that the seed link between Zeynep and Ali stays for Flow 1.

**Coverage.** Backend coverage is measured in the *Server* job (`npm run test:coverage`). At v0.2 the backend branch coverage is above 90%, well over the 40% target in NFR-04.

---

## 7. User Interface

The screens follow the example screens in Appendix A of the assignment; the interface text is in Turkish. Screenshots are taken from the running application with the seed data.

| Screen | Image | Module |
|---|---|---|
| Login | ![Login](img/ui-login.png) | M1 |
| Parent – weekly dashboard (schedule, tasks, recent observations, statistics, AI summary) | ![Parent dashboard](img/ui-parent-dashboard.png) | M3, M4, M5, M7, M8 |
| Parent – linked specialists | ![Linked specialists](img/ui-specialists.png) | M2 |
| Parent – documents | ![Documents](img/ui-documents.png) | M6 |
| Specialist – child profile and new observation | ![Specialist screen](img/ui-specialist-child.png) | M2, M5, M8 |
| Specialist – assign and track tasks | ![Assign and track tasks](img/ui-assign-task.png) | M4 |
| Child – my tasks | ![My tasks](img/ui-child-tasks.png) | M4 |
| Parent and specialist – weekly statistics | ![Weekly statistics](img/ui-weekly-stats.png) | M7 |

---

## 8. Change Log

| Date | Change | By |
|---|---|---|
| 2026-11-02 | First version: architecture, module design, data model, API and critical flows | Synergy team |
| 2026-11-14 | Children stored in the `users` table (role `child`, `parent_id`) instead of a separate CHILD table; login paths changed to `/api/login` and `/api/me`; M1 components updated to the code | Bekir Kaan Çalışkan |
| 2026-12-05 | Final version: M4 and M7 components and API rows updated to the code, `requireChildAccess` use described, new Testing section (unit, frontend, end-to-end, CI, coverage), screenshots for M4 and M7 | Bekir Kaan Çalışkan |
| 2026-12-06 | Final M3, M5 and M8 sections: components updated to the code, M8 AI module design (section 2.1), `503` error, Flow 3 updated, EVENT without `created_by`, Vite proxy added to the design decisions | Irmak Konak |
| 2026-12-13 | FR-M3-06: `created_by` in EVENT, `PUT` and `DELETE /api/events/:eventId`, M3 components updated | Irmak Konak |
| 2026-12-20 | Final M1, M2 and M6 sections: components updated to the code, new sections 2.2 (login, roles, child access, child selection) and 2.3 (documents), M2 and M6 API rows with status codes, `m1-m2-m6.spec.js` in Testing, screenshots for login, specialists and documents | Aleyna Tanrıverdi |
| 2026-12-26 | FR-M8-09: `SummaryFeedback` and `rateSummary` in the M8 design, `SUMMARY_FEEDBACK` in the data model, `POST /api/children/:childId/summary/feedback` in the API | Irmak Konak |
