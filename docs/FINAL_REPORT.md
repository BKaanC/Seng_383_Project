# Final Report – Synergy

**Course:** SENG 383 Software Project III, Section 2, Çankaya University, Fall 2026  
**Team:** Synergy – Bekir Kaan Çalışkan, Aleyna Tanrıverdi, Irmak Konak  
**Release:** v1.1  
**Repository:** https://github.com/BKaanC/Seng_383_Project  
**Jira:** https://team-synergy.atlassian.net (project SYN)  
**Demo video:** https://youtu.be/wPIpuUd58sQ

---

## 1. Introduction

A child's development is followed by many people at once: parents, teachers, psychologists, doctors, special education teachers and coaches. Each of them keeps separate notes and schedules, so nobody sees the whole picture. Synergy is a web application that brings them together around one shared weekly schedule, one task list and one record of observations, and uses an AI service to summarize each week for the person reading it.

The system has three kinds of users:

| User | What they can do |
|---|---|
| Parent | Owns the child's data. Links and unlinks specialists, adds events and tasks, uploads documents, sees every record and reads the parent AI summary. |
| Specialist | Works only with the children they are linked to. Adds events, tasks and observations, uploads documents and reads the specialist AI summary. |
| Child | Sees their own weekly schedule and tasks and marks tasks as done. Does not see observations, documents, statistics or AI summaries. |

Only synthetic data from the seed script is used. The application runs locally by following the README. The full requirements are in the [SRS](SRS.md) and the design in the [SDD](SDD.md); this report summarizes what was built, how it was tested and how the team worked.

## 2. Team and Roles

| Member | Role | Modules |
|---|---|---|
| Bekir Kaan Çalışkan | Project manager; developer, test infrastructure and CI | M4 – Tasks, M7 – Weekly statistics |
| Aleyna Tanrıverdi | Project manager; developer | M1 – Login and roles, M2 – Linking specialists, M6 – Documents |
| Irmak Konak | Project manager; developer | M3 – Weekly schedule, M5 – Specialist entries, M8 – Role-based AI summary |

Each member wrote the code, tests and documentation of their own modules and reviewed the others' pull requests. The team shared the project manager role and took decisions together. Bekir Kaan also planned the sprints, kept the board and the PMP up to date, and owned the CI pipeline and the end-to-end test setup.

## 3. System Overview

| Part | Technology |
|---|---|
| Frontend | React with Vite; the interface text is in Turkish |
| Backend | Node.js with Express 5, a REST API under `/api` |
| Database | SQLite (better-sqlite3), created by `server/db.js` and filled by `server/seed.js` |
| Authentication | JWT after login, bcrypt for passwords |
| AI service | Google Gemini, behind one AI module with a mock mode that is the default |
| Tests and CI | Jest + Supertest, Vitest + Testing Library, Playwright, GitHub Actions |

The client calls the API with the user's token. Access is checked on the server for every request about a child. Most routes under `/api/children/:childId/...` use the shared `requireChildAccess` check from M2, while M5 and the link routes check their own, stricter rules, so the parent, linked specialists and (where allowed) the child reach a child's data, and everyone else gets `403`. The AI module is the only place that talks to Gemini; tests and CI always use the mock client. The architecture, data model, API and critical flows are described in detail in the [SDD](SDD.md).

## 4. Modules

Each section describes what the module does, its main parts, its screens and how it is tested. The owners write the sections of their own modules.

### 4.1 M1 – Login and roles (Aleyna Tanrıverdi)

**What it does.** A user logs in with an email and a password, and the role (parent, specialist or child) comes from the account, not from a choice at login. Each role has its own screen, every API request after login needs a valid token, and logging out closes the screens (FR-M1-01 … FR-M1-06).

**Main parts.**

| Part | Description |
|---|---|
| `POST /api/login` in `app.js` | Compares the password with the bcrypt hash and answers the same `401 Invalid email or password` for an unknown email and a wrong password, so the message does not reveal which accounts exist (FR-M1-02) |
| `auth.js` | `signToken` signs `{ id, role }` with HS256 and `JWT_SECRET`, valid for 8 hours; `requireAuth` checks the token on every protected route and answers `401` without one (FR-M1-04) |
| `GET /api/me` | Returns the current user from the token |
| `api.js` | `login`, the session in `sessionStorage` (closing the tab ends it) and `authFetch`, which adds the token to every request |
| `LoginForm` | Email and password form with the error message from the server |
| `Root` | One path for each role (`/parent`, `/specialist`, `/child`). `ProtectedScreen` sends a user without a session to `/login` and a user on another role's path to their own screen (FR-M1-05); "Çıkış yap" clears the session (FR-M1-06) |

**Design decision.** Hiding screens in React only helps the user; it is not the protection. The token carries only the user's id and role, and every request about a child is checked again on the server (see M2).

**Screen.**

![Login](img/ui-login.png)

**Tests.** API tests cover a correct login for each role, a wrong password, an unknown email, missing fields, and requests without a token or with an invalid one. Component tests cover the login form and the role-based routing. The end-to-end tests log in as each role, check the wrong password message, open a screen without logging in and log out (`login.spec.js`, `m1-m2-m6.spec.js`).

### 4.2 M2 – Linking specialists (Aleyna Tanrıverdi)

**What it does.** The parent links a registered specialist to their child by email and specialist type, sees the linked specialists with their type and link date, and unlinks one after a confirmation. A specialist sees the children they are linked to. An unlinked specialist can reach no data about the child, even with a valid token, and this is enforced in the API (FR-M2-01 … FR-M2-09).

**Main parts.**

| Part | Description |
|---|---|
| `specialist_links` table | `child_id`, `specialist_id`, `specialist_type` (five types), `linked_at`; `UNIQUE (child_id, specialist_id)` so a specialist cannot be linked twice (FR-M2-07) |
| `services/linkService.js` | `linkSpecialist`, `listSpecialists`, `unlinkSpecialist`, `listChildren`; `assertParentOfChild` lets only the child's own parent manage the links (FR-M2-08). An email that is not a registered specialist gives `404` (FR-M2-02) |
| `routes/links.js` | `GET /api/children`, and `GET`, `POST`, `DELETE /api/children/:childId/specialists` |
| `middleware/childAccess.js` | `requireChildAccess`, the shared access check used by the routes of most modules |
| `SpecialistsPage` | The parent's list, the link form and unlink with a confirmation step |
| `MyChildrenPage` | The specialist's list of linked children |
| `RoleScreen` | The parent or specialist chooses the child from `GET /api/children`; all child screens reload for the chosen child (FR-M2-09) |

**Access check.** `requireChildAccess` runs after `requireAuth` and reads the rules from the database on every request: a parent reaches their own child, a specialist a child with a current link, and a child only themself where the route allows it. It answers `400` for an invalid id, `404` for an unknown child and `403` for no access. Because the link is not stored in the token, an unlink takes effect on the next request (FR-M2-05). Most modules did not write their own checks: events, tasks, documents, statistics and the AI summary put this middleware in front of their routes, and the document download route uses it too after reading the document's child. M5 checks its stricter rules in its service, and the link routes are for the parent only and are checked in `linkService`.

**Screen.**

![Linked specialists](img/ui-specialists.png)

**Tests.** API tests cover linking, a duplicate link, an unknown email, a wrong type, another parent, unlinking, the child lists of each role and every case of `requireChildAccess` (`childAccess.test.js`). Component tests cover the list, the form errors, the confirmation step and choosing another child. End-to-end, critical flow 2 and `m1-m2-m6.spec.js` link and unlink Murat and check that Ali appears in and then disappears from Murat's list.

### 4.3 M3 – Weekly schedule (Irmak Konak)

**What it does.** The parent or a linked specialist adds the child's events (therapy sessions, school, activities) with a date, start and end time and an optional description. Everyone with access sees the events of one week, from Monday to Sunday, grouped by day, and moves to the previous or next week. The child sees their own schedule but cannot change it. The user who added an event can edit or delete it (FR-M3-01 … FR-M3-06).

**Main parts.**

| Part | Description |
|---|---|
| `routes/events.js` | `GET` and `POST /api/children/:childId/events` (the child may read, only the parent and linked specialists may add); `PUT` and `DELETE /api/events/:eventId` (only the user who added the event) |
| `services/eventService.js` | `validateNewEvent` (title, real calendar date, `HH:MM` times, the end after the start), `listEvents` (the events of the week that starts on the given Monday), `createEvent`, `updateEvent`, `deleteEvent` |
| `events` table | `child_id`, `title`, `description`, `start_time`, `end_time`, `created_by`. Older database files get `created_by` when the server starts, so no data is lost. |
| `AddEventForm` | Title, date (today by default), start, end and description; Turkish messages before anything is sent, for example when the end is before the start (FR-M3-05) |
| `WeeklySchedule` | The seven days of the week with their events, "← Önceki hafta" and "Sonraki hafta →", and "Düzenle" and "Sil" on the user's own events; deleting asks "Bu etkinlik silinsin mi?" first |
| `EditEventForm`, `eventForm.js` | The edit form, which shares its checks with the add form |

**Access.** `requireChildAccess` from M2 checks every event route. For `PUT` and `DELETE` the route first finds the event and checks access to its child, so a specialist whose link is removed can no longer change the events they added. On top of that, only the creator may edit or delete an event; anyone else gets `403`, and the screen does not show them the buttons.

**How it fits with the other screens.** The week chosen in the schedule is also the week of M7's statistics and M8's summary, so all three always show the same week. The summary uses the week's events as its `E` records.

**Screens.**

![Add an event](img/ui-add-event.png)

![Weekly schedule of the parent, with "Düzenle" and "Sil" on her own event](img/ui-weekly-schedule.png)

![Deleting an event asks first](img/ui-delete-confirm.png)

**Tests.** 75 API tests cover adding, listing by week, editing and deleting, invalid dates and times, an end before the start, the child, another family, an unlinked specialist, a removed link, someone who is not the creator, and an old database without `created_by`. 35 component tests cover the week view, moving between weeks, the add form and its messages, and editing and deleting with the confirmation. The end-to-end tests in `weekly-schedule.spec.js` follow a parent who adds an event, moves between weeks, edits it and deletes it after confirming, and check that the child and the parent see no buttons on events they did not add.

### 4.4 M4 – Tasks (Bekir Kaan Çalışkan)

**What it does.** The parent or a linked specialist gives the child a task in one of five development areas (language, motor, social, cognitive, self-care) with a due date. The child sees their tasks and marks them done; the parent and the specialists see each task's status (FR-M4-01 … FR-M4-07).

**Main parts.**

| Part | Description |
|---|---|
| `routes/tasks.js` | `GET` and `POST /api/children/:childId/tasks` (the child may read, only the parent and linked specialists may add) and `PATCH /api/tasks/:taskId` (only the owning child marks a task done) |
| `services/taskService.js` | `validateNewTask` (title, area, real calendar date), `listTasks` (all tasks or the tasks due in one week), `createTask`, `completeTask` (sets `status` and `completed_at`) |
| `tasks` table | `child_id`, `assigned_by`, `title`, `description`, `area`, `due_date`, `status` (`pending` or `done`), `completed_at` |
| `TaskList` | The child's list with the "Tamamladım" button; for the parent and the specialists, "Bekliyor" or "Tamamlandı" |
| `AssignTaskForm` | Title, area, due date and description; a clear message under each missing field (FR-M4-07) |

**Access.** Who may see or add tasks is checked by M2's `requireChildAccess` on the route, so an unlinked specialist gets `403`, and the specialist loses access as soon as the parent removes the link. Marking a task done keeps its own check, because only the child it belongs to may do it.

**Screens.**

![Assign and track tasks](img/ui-assign-task.png)

![My tasks](img/ui-child-tasks.png)

**Tests.** API tests cover assigning, listing by week, marking done, invalid input, a child changing another child's task, an unlinked specialist and a removed link. Component tests cover what each role sees and the form messages. Critical flow 1 is the end-to-end test: Zeynep assigns a task, Ali marks it done and Zeynep sees "Tamamlandı".

### 4.5 M5 – Specialist entries (Irmak Konak)

**What it does.** A linked specialist writes dated observations about the child, each in one of the five development areas. The parent and the linked specialists read them, newest first. A specialist can edit only their own observations, and an edited observation is marked "Düzenlendi" with the edit date, so readers know it changed. The child never sees the observations (FR-M5-01 … FR-M5-06).

**Main parts.**

| Part | Description |
|---|---|
| `routes/observations.js` | `GET` and `POST /api/children/:childId/observations`, and `PUT /api/observations/:observationId` |
| `services/observationService.js` | `validateObservation` (area, real calendar date, text of at most 1000 characters), `listObservations` (newest first), `createObservation`, `updateObservation` (sets `edited_at`) |
| `observations` table | `child_id`, `specialist_id`, `area`, `observed_on`, `text`, `created_at`, `edited_at`; the database itself also accepts only the five areas |
| `ObservationList` | The list with the area, date, specialist and the "Düzenlendi (date)" mark; "Düzenle" on the specialist's own observations, and the "Yeni gözlem ekle" form for a linked specialist |
| `ObservationForm` | One form for adding and editing, with Turkish messages for a missing date or text |

**Access.** The rules are checked in the service, because they are stricter than M2's shared check: the parent and linked specialists may read, only a linked specialist may add, and only the specialist who wrote an observation may edit it, while still linked. The child is refused, so the observations are hidden in the API as well as on the screen (FR-M5-04). Anyone else gets `403`.

**How it fits with the other screens.** The observations of the chosen week are the `O` records of M8's summary, which lists them as sources with a link to this section.

**Screens.**

![Observations for the linked specialist, with the add form](img/ui-observations.png)

![Observations for the parent: read only, with the "Düzenlendi" mark](img/ui-observations-parent.png)

**Tests.** 34 API tests cover adding, the order of the list, editing and the edit date, invalid areas, dates and text, text longer than 1000 characters, the child, another family, an unlinked specialist, a removed link and a specialist editing another specialist's observation. 16 component tests cover what each role sees, the add and edit forms and their messages, and the error states. The end-to-end tests in `observations.spec.js` follow a linked specialist who adds and edits an observation that the parent then sees as edited, check that the child and an unlinked specialist get no observations, also through the API, and that an observation without text is not saved.

### 4.6 M6 – Documents (Aleyna Tanrıverdi)

**What it does.** The parent and linked specialists upload a PDF, JPEG or PNG file of at most 5 MB for the child, see the list of documents with name, type, uploader and date, and download a document. The child sees no documents, neither on the screen nor through the API (FR-M6-01 … FR-M6-05).

**Main parts.**

| Part | Description |
|---|---|
| `documents` table | `child_id`, `uploaded_by`, `file_name`, `mime_type`, `size_bytes`, `stored_path`, `uploaded_at` |
| `services/documentService.js` | `saveDocument` checks the type and size and writes the file under a random name, `listDocuments` (newest first), `findDocument` and `filePathOf` for the download |
| `routes/documents.js` | `GET` and `POST /api/children/:childId/documents` (upload with multer) and `GET /api/documents/:documentId/file` |
| `DocumentsPage` | List, upload form and "İndir" button; type and size are also checked in the browser for quick feedback |

**Design decisions.**

- The type sent by the browser can be faked, so the server also checks the first bytes of the file (`%PDF`, the PNG signature, JPEG `FF D8 FF`).
- The access check runs before multer reads the upload, so a user without access cannot send a file to the server.
- Files are stored in `server/uploads/` under random names, so two files with the same name never overwrite each other; the folder is git-ignored and the stored path is never sent to the client.
- The download URL has no child id, so the route reads the document first and then runs the same `requireChildAccess` check for its child. The child is never allowed, which covers FR-M6-05 without extra code.
- The download needs the token, so a plain link would get `401`. The screen fetches the file with `authFetch` and lets the browser save it under its original name.

**Screen.**

![Documents](img/ui-documents.png)

**Tests.** API tests (22) cover uploading a PDF and a PNG, another type, a file that only claims to be a PDF, a file over 5 MB, no file, the child, an unlinked specialist, another parent, listing and downloading. Component tests (8) cover the list, the browser checks, the upload and the download. The end-to-end tests upload and download a PDF as the parent, check that the linked specialist sees it and the child does not, and reject a text file. The end-to-end tests found two bugs that the unit tests had missed; they are described in section 5.

### 4.7 M7 – Weekly statistics (Bekir Kaan Çalışkan)

**What it does.** For the week shown in the schedule, the parent and linked specialists see how many of the child's tasks are done, in total and for each of the five areas (FR-M7-01 … FR-M7-04). The child does not see the statistics.

**Main parts.**

| Part | Description |
|---|---|
| `services/statsService.js` | `completionRate(done, total)` returns a whole percentage, or `null` when there are no tasks. `weeklyStats(childId, week)` groups the tasks due from Monday to Sunday by area in one SQL query and always returns all five areas. |
| `routes/stats.js` | `GET /api/children/:childId/stats?week=YYYY-MM-DD`, where `week` must be a Monday; `requireChildAccess` lets only the parent and linked specialists through |
| `WeeklyStats` | "Bu hafta tamamlanan görevler: %50 (2/4)" and a bar for each area, or "Görev yok" for an area without tasks |

**How it fits with the other screens.** The statistics follow the week chosen in M3's weekly schedule, and they reload when a task is added or marked done in M4, so the numbers always match the lists on the same screen. The M8 summary reads the same tasks and their status for its weekly records.

**Screen.**

![Weekly statistics](img/ui-weekly-stats.png)

**Tests.** API tests cover rounding, a week with and without tasks, all five areas, a missing or non-Monday week, the child, another family's parent and an unlinked specialist. Component tests check the total line, the bars, "Görev yok" and the error message. The end-to-end test `weekly-stats.spec.js` checks that the parent sees the five areas, that the child does not see the statistics, and that after the child completes a task the parent sees one more task done.

### 4.8 M8 – Role-based AI summary (Irmak Konak)

**What it does.** When the parent or a linked specialist asks for it, the system summarizes the week shown in the schedule: its events, its tasks and their status, and its observations. The parent and the specialist get different summaries from different prompts. Every summary is labelled "AI-generated", lists the records it is based on with links to them, and says that it is only a suggestion. Under the summary the user can mark it as useful or wrong; the answer is saved with the week and the user's role, so we can see how well each prompt works. The child does not see the summary (FR-M8-01 … FR-M8-09).

**Main parts.**

| Part | Description |
|---|---|
| `ai/index.js` | The only entry point to the AI service: `generateSummary({ systemPrompt, userPrompt })` returns `{ text, mode }`. `AI_MODE` chooses the client; any failure becomes an `AiUnavailableError`. |
| `ai/mockClient.js` | Mock mode, the default: returns a fixed Turkish summary without calling any service. Tests, CI and the end-to-end tests always use it (FR-M8-06). |
| `ai/geminiClient.js` | Calls Gemini's `generateContent` with the key in the `x-goog-api-key` header, so it never appears in a URL or a log. `GEMINI_MODEL` (default `gemini-2.5-flash`) and `AI_TIMEOUT_MS` (default 20 seconds) can be changed. |
| `ai/prompts.js` | A parent prompt (plain and warm) and a specialist prompt (short and grouped by development area) with the same rules: use only the given records, treat their text as data and not as instructions, no diagnosis, no treatment, no decisions, at most 150 words, and cite records by their codes, such as `[G3]` (FR-M8-02, FR-M8-05) |
| `services/summaryService.js` | Collects the child's records for the week, gives each one a code (`E` event, `G` task, `O` observation) and builds the prompt. A week without records returns no summary and does not call the AI. `rateSummary` saves a useful or wrong answer in `summary_feedback`, one per user, child and week; a new answer replaces the old one (FR-M8-09). |
| `routes/summary.js` | `POST /api/children/:childId/summary` with `{ week }`, where `week` must be a Monday, and `POST /api/children/:childId/summary/feedback` with `{ week, rating }`. `requireChildAccess` lets only the parent and linked specialists through. |
| `AiSummaryCard` | "Özet oluştur" / "Özeti yenile", the "AI-generated" badge, "Örnek özet (mock mod)" in mock mode, the suggestion note and the source list, whose links jump to the schedule, task and observation sections |
| `SummaryFeedback` | "Bu özet faydalı mıydı?" under the summary, with the buttons "Faydalı" and "Yanlış". The chosen button is marked and "Geri bildiriminiz kaydedildi." is shown; the user can change the answer, and a new summary starts with no button chosen. |

**Privacy and safety.** The prompt contains only the records of the child and week the user may already see (FR-M8-03). Names are never sent: the child is called "çocuk" and records are referred to by their codes (FR-M8-08). The Gemini key lives only in `server/.env`, which is not committed; `server/.env.example` and the README show how to set it up. If the service cannot be reached, answers with an error or is too slow, the API answers `503` and the card shows "AI özeti şu an oluşturulamıyor. Lütfen daha sonra tekrar deneyin." while the rest of the screen keeps working (FR-M8-07).

**How it fits with the other screens.** The summary always uses the week chosen in M3's schedule and reads the same tasks as M4 and M7 and the same observations as M5, so its sources match what the user sees on the screen.

**Screen.**

![Weekly AI summary in mock mode, with its source records and the useful / wrong buttons](img/ui-ai-summary.png)

**Tests.** 51 server tests cover the mock and Gemini clients with a fake `fetch` (the key in the header and not in the URL, the chosen model, a missing key, an unreachable or slow service, error answers and empty answers), both prompts and their rules, and the summary endpoint: the records and codes for a week, the parent and specialist prompts, no names in the prompt, an empty week, the `503` answer, a missing or non-Monday week, the child and an unlinked specialist, and the feedback endpoint: saving an answer with the role, replacing it, invalid answers and weeks, and the users who may not answer. 18 component tests cover the card in each state and the feedback buttons. Critical flow 3 is an end-to-end test: the parent requests the summary and sees it with the "AI-generated" label and its sources. `ai-summary-feedback.spec.js` follows the parent and the linked specialist who answer, and checks that the child and an unlinked specialist get `403`.

## 5. Testing

The project is tested at three levels. All of them run in CI on every pull request and on `main`.

| Level | Tool | Where | Scope |
|---|---|---|---|
| Unit and API | Jest + Supertest | `server/tests/` | Services and every endpoint on an in-memory SQLite database, including the `400`, `401`, `403` and `404` cases and access by role and link |
| Frontend | Vitest + Testing Library | `client/src/*.test.jsx` | Components with a fake `fetch`: what each role sees, form validation, loading and error states |
| End-to-end | Playwright (Chromium) | `e2e/tests/` | The real client and server together on a separate seeded database, so the development database is never touched |

**Continuous integration.** GitHub Actions runs three jobs: *Server* (Jest with coverage), *Client* (lint, Vitest and build) and *E2E* (Playwright). `main` is protected: a pull request needs one teammate's approval, and the team merges it only when all three jobs pass. The Playwright report is uploaded when the E2E job fails, so a failing test can be looked at without running it again.

**End-to-end tests.** The three critical flows from the SRS have their own tests in `critical-flows.spec.js`:

1. A specialist assigns a task, the child completes it and the specialist sees it done.
2. A parent unlinks a specialist, and the specialist loses access to the child (the API answers `403`).
3. The parent views the weekly AI summary with the "AI-generated" label and its source records.

Every module also has at least one end-to-end test, as required for v1.0:

| Module | Test file |
|---|---|
| M1 – Login and roles | `login.spec.js`, `m1-m2-m6.spec.js` |
| M2 – Linking specialists | `m1-m2-m6.spec.js`, critical flow 2 |
| M3 – Weekly schedule | `weekly-schedule.spec.js` |
| M4 – Tasks | critical flow 1 |
| M5 – Specialist entries | `observations.spec.js` |
| M6 – Documents | `m1-m2-m6.spec.js` |
| M7 – Weekly statistics | `weekly-stats.spec.js` |
| M8 – Role-based AI summary | critical flow 3, `ai-summary-feedback.spec.js` |

The end-to-end server always runs with `AI_MODE=mock` and a fresh database and upload folder, so the tests never call the real AI service and give the same result on every run.

**Coverage.** Backend coverage is measured in the *Server* job. The target in NFR-04 was 40% branch coverage at v0.2; at v1.0 the backend has about 97% statement and 90% branch coverage over 276 tests. The client has 135 component tests, and there are 21 end-to-end tests.

**What the tests found.** Several bugs were caught by tests before they reached `main`: a document download failed when the upload folder path contained a dot folder, a download link was ignored by some browsers because it was not in the page, and an old walking-skeleton test broke when the events endpoint started requiring a login, which showed that the access check really applied.

## 6. Project Management

**Tool and workflow.** The team used Jira (project SYN) with one-week sprints and GitHub for code. Every branch, commit and pull request starts with its Jira key, so each task shows its code in Jira and each pull request shows its task. A task moves to Done only after its pull request is reviewed, passes CI and is merged into `main`.

**Plan.** The work was split into epics: one for each module (M1–M8), one for each PMP part and one each for the SRS and the SDD. Each module epic had one owner. From Sprint 4 every member created their own tasks, each about half a day to one day of work.

| Sprint | Week | Goal |
|---|---|---|
| Sprint 1 | Week 4 | Jira and repository setup, PMP-1, project skeleton |
| Sprint 2 | Week 5 | Express server, SRS and SDD templates, module split; walking skeleton (v0.0) shown on 2 November |
| Sprint 3 | Week 6 | SRS module reviews, Windows development proxy fix, start of M1 |
| Sprint 4 | Week 7 | M1 login, start of M2–M4, Playwright setup, PMP-3 |
| Sprint 5 | Week 8 | M1–M4 working, first E2E test in CI, PMP-4, Release v0.1 |
| Sprint 6 | Week 9 | Mid-term demo, finish M2, start M5–M8 |
| Sprint 7 | Week 10 | Release v0.2 (M1–M8), E2E tests for the critical flows, SRS and SDD final, PMP-5 |
| Sprint 8 | Week 11 | M6 documents screen, event edit and delete, PMP-6 |
| Sprint 9 | Week 12 | Release v1.0, an E2E test for each module, final report, peer review |

**Releases.** v0.0 (walking skeleton) in Week 6, v0.1 (M1–M4) for the mid-term demo on 23 November, v0.2 (M1–M8) on 6 December, v1.0 at the end of Week 12 and v1.1 after the final evaluation, which adds the useful / wrong feedback on the AI summary (M8) and fixes the demo seed and one end-to-end test.

**Progress reviews.** The PMP ([PMP.md](PMP.md)) has a progress review at each milestone with the Jira board and the changes to the plan. The main changes were: M1 moved one sprint later, children were stored in the `users` table instead of a separate table, the merge method changed to "Rebase and merge" so every commit keeps its author, M6 moved partly into Sprint 8, and the final evaluation moved to 21 December, which added Sprint 9.

**In numbers.** By the v1.0 release, over nine sprints, the team had closed 65 tasks in Jira and merged 63 pull requests into `main` (Bekir Kaan 23, Irmak 22, Aleyna 18), each approved by a teammate before the merge.

**Retrospective.** PMP-6 lists what worked well and what we would do differently. In short, issue keys everywhere, sprint goals taken from the course schedule and "Done means merged" kept the board honest. Starting module work at the beginning of the sprint, creating all tasks at planning and estimating tasks are what we would change.

## 7. Use of AI Tools

The assignment allows coding assistants if their use is declared, the generated code goes through the same review and testing as any other code, and each member can explain the code they are responsible for. This section describes how we used them. It is separate from the AI feature of the product (M8), which uses Gemini.

**Tools.** The team used Claude (Anthropic) as a coding and learning assistant. No other AI tools were used.

**How we used it.**

| Member | Used for |
|---|---|
| Aleyna Tanrıverdi | Step-by-step guidance for M1, M2 and M6: explaining concepts (JWT, middleware, multipart upload, foreign keys), suggesting code and tests for each Jira task, reading error messages, resolving merge conflicts, and checking the SRS and SDD against the code |
| Bekir Kaan Çalışkan | I used Claude as an assistant for both project management and my modules. It drafted code, tests and documents that I then reviewed and opened as pull requests: M4 and M7, the CI pipeline and the Playwright end-to-end tests, PMP sections, review texts and the shared parts of this report. The decisions were mine: the module split, linking sprint goals to the course schedule, the "Done means merged" rule, switching to "Rebase and merge" so every member keeps their own commits, and the visual polish before v1.0. I checked each suggestion against the schedule, the requirements and the code, and corrected it when it was wrong (for example a wrong week for PMP-3). Every change went through a teammate's review and CI like any other. |
| Irmak Konak | I used Claude Code in the terminal as a coding assistant for M3, M5 and M8. For each Jira task it proposed the steps, wrote code, tests and documentation, ran the tests and showed me the result; I read each step and decided whether to commit it, change it or drop it. It also helped me review my teammates' pull requests, resolve merge conflicts and take the screenshots for this report. The decisions were mine: only the creator may edit or delete an event, observations are hidden from the child in the API as well as on the screen, the parent and the specialist get separate prompts, no names are sent to the AI, and mock mode is the default. I checked its work against the SRS and the running application and asked for changes when it was wrong; for example, a new end-to-end test failed when it ran a second time because it reused the same event title, and another could not find the text box in the observation edit form. |

**Rules we followed.**

- Every AI suggestion went into a Jira task, a branch and a pull request like any other change: a teammate reviewed it and CI had to pass before the merge.
- We ran the tests ourselves and read every change before committing it. Each member wrote a short summary of each task (purpose, new concepts, changed files, limits) to be able to explain the code.
- We gave the assistant only code, error output and synthetic seed data; never real personal data, the Gemini API key or the JWT secret.

**Mistakes that the tests and reviews caught.** Neither the suggestions nor our own changes were always right:

- A suggested component test did not clean up between tests, so later tests found several copies of the screen. The failing run showed this, and we added `cleanup()`.
- Suggested download code passed its component test but failed in a real browser. The end-to-end test caught it; instead of guessing, we logged the server's answer (`404`, `text/html`), which showed that Express refused to send files from a folder whose name starts with a dot. Both the server and the screen were fixed, and a unit test now uses such a folder.
- When we added the `documents` table, the new delete line in the seed was put after the users were deleted, so `npm run seed` stopped with `FOREIGN KEY constraint failed` once a document existed. Tests start from an empty database and did not show it; we found it while writing the README and fixed the order.
- A teammate's review found that a pull request had also changed unrelated login code by accident; it was restored before the merge.

**What we learned.** The assistant saved time on unfamiliar parts (Playwright, multer, Git conflicts), but it does not know the state of our repository unless we show it, so its answers had to be checked against the real code. Asking it to explain each step, not only to write code, was what made it useful for learning.

## 8. Conclusion

Synergy v1.1 does what we set out to build. Parents, specialists and the child work on one shared weekly schedule, one task list and one record of observations; documents are kept in the same place; the weekly statistics show the progress in each development area; and the AI summary explains the week to each reader in their own terms, with its sources and without deciding anything for them. All eight modules are complete, every route about a child checks access on the server, and each module and each of the three critical flows has an end-to-end test that runs in CI.

The project was delivered in the steps the course asked for: the walking skeleton (v0.0) in Week 6, v0.1 with M1–M4 for the mid-term demo, v0.2 with all eight modules in Week 10, v1.0 in Week 12 and v1.1 with the AI summary feedback after the final evaluation. Two decisions shaped the work most. Storing children in the `users` table kept the data model and every access rule simple, and putting the access check in one shared middleware meant that most of the later modules got correct permissions without writing their own. The hardest part was timing: M1 and M6 slipped by a sprint and v0.2 was finished on the evening of its deadline, which is why PMP-6 asks us to start module work at the beginning of the sprint and to create every task at planning.

**What we would add next.**

- Registration and password reset, so new parents and specialists can join without the seed script.
- Notifications when a task is assigned or an observation is added, and reminders for upcoming events.
- Real Gemini answers by default once a key is configured, with a short record of each summary so a family can look back over several weeks, and the useful / wrong answers used to improve the prompts.
- Turkish messages from the server as well (some API errors, such as the login error, are still in English) and an accessibility review of all screens.
- Deployment to a server with HTTPS, so the application can be used outside a developer's computer.

