# Synergy – AI-Assisted Child Development Platform

SENG 383 Software Project III, Fall 2026 · Team Synergy (Group G-4, Section 2)

A web-based decision support platform that brings a child's parent and specialists together around one shared weekly schedule, task list and record of observations, with a role-based AI summary that supports but never makes decisions.

- **Jira board:** https://team-synergy.atlassian.net/jira/software/projects/SYN/boards/1
- **Documents:** [SRS](docs/SRS.md) · [SDD](docs/SDD.md) · [PMP](docs/PMP.md)

## Current release

**v0.2 – M1–M8.** Parents, specialists and children log in and see a screen for their role (M1). The parent links and unlinks specialists, and only linked specialists can reach a child's data (M2). Parents and specialists add events to the weekly schedule (M3) and assign tasks that the child marks done (M4). Linked specialists write and edit observations (M5). Parents and linked specialists upload, list and download PDF and image documents, which the child cannot see (M6). The weekly statistics show the completion rate in total and for each development area (M7). Parents and specialists get a role-based weekly AI summary, labelled "AI-generated", with mock mode by default (M8). End-to-end tests cover the three critical flows in CI.

Demo accounts (seed data, password `Test1234`): `ayse@test.com` (parent), `zeynep@test.com` (specialist linked to Ali), `murat@test.com` (specialist, not linked), `ali@test.com` (child). The seed puts the tasks, events and observations in the current week.

## Requirements

- Node.js 22.9 or newer (`node -v`); `npm start` uses `--env-file-if-exists`, added in 22.9
- npm 10 or newer

## Getting started

Open two terminals in the repository folder.

**Terminal 1 – server**

```bash
cd server
npm install
npm run seed     # creates server/data/app.db with synthetic sample data
npm start        # http://localhost:3001
```

Check that it works: open http://localhost:3001/api/health → `{"status":"ok"}`

**Terminal 2 – client**

```bash
cd client
npm install
npm run dev      # http://localhost:5173
```

Open http://localhost:5173 and log in with one of the demo accounts above (password `Test1234`).

## Troubleshooting

| Problem | What to do |
|---|---|
| `npm error enoent ... package.json` | Run npm commands inside `server`, `client` or `e2e`, not in the repository folder. |
| `npm install` in `server` fails while building `better-sqlite3` (`gyp`, `node-gyp`, `MSBuild`) | Check `node -v`: use 22.9 or newer, preferably an LTS version (22 or 24), which has ready-made builds. On Windows, if it still fails, install Visual Studio Build Tools with the "Desktop development with C++" workload and run `npm install` again. |
| The server or the tests stop without a message after you change the Node version | `better-sqlite3` is built for one Node version. Delete `server/node_modules` and run `npm install` again. With nvm, run `node -v` in the same terminal to see which version is really used. |
| `EADDRINUSE`: port 3001 or 5173 is already in use | Another server is still running. Stop it with Ctrl+C in its terminal. |
| The demo accounts cannot log in | Run `npm run seed` in `server` to reset the sample data, then restart the server. |
| The login form says "Sunucuya ulaşılamadı" | Start the server first (Terminal 1) and check http://localhost:3001/api/health. |

## Tests

```bash
cd server && npm test            # Jest + Supertest (API tests)
cd server && npm run test:coverage
cd client && npm test            # Vitest (component tests)
cd client && npm run lint
```

End-to-end tests (Playwright) start the API with the seed data and the client, then test them in a browser:

```bash
cd e2e
npm install
npx playwright install chromium   # once
npm test
```

Stop the development servers first: the end-to-end tests start their own server on port 3001, on a separate database and upload folder in `e2e/.data`, so `server/data/app.db` is never touched.

The same checks run in GitHub Actions on every pull request and on every push to `main`.

## Project structure

```
client/   React (Vite) frontend
server/   Express REST API, SQLite database, seed script, tests
e2e/      Playwright end-to-end tests
docs/     SRS, SDD and PMP
.github/  CI workflow
```

## Configuration

| Variable | Where | Default | Purpose |
|---|---|---|---|
| `PORT` | server | `3001` | API port |
| `DB_PATH` | server | `server/data/app.db` | SQLite file (`:memory:` in tests) |
| `JWT_SECRET` | server | development value | Secret used to sign login tokens |
| `UPLOAD_DIR` | server | `server/uploads` | Folder for uploaded documents (M6), created automatically |
| `AI_MODE` | server | `mock` | `mock` returns a fixed summary without calling the AI service (tests, CI); `gemini` calls the Gemini API |
| `GEMINI_API_KEY` | server | – | Gemini API key, needed only when `AI_MODE=gemini` |
| `GEMINI_MODEL` | server | `gemini-2.5-flash` | Gemini model used for the summary |
| `AI_TIMEOUT_MS` | server | `20000` | How long to wait for the AI service |

Secrets (JWT secret, Gemini API key) are kept in `server/.env`, which is never committed. `npm start` reads this file if it exists; without it the server uses the defaults above.

## AI summary (M8)

Parents and linked specialists see a "Haftalık AI özeti" card at the bottom of their screen. "Özet oluştur" asks for a summary of the week shown in the schedule.

**Mock mode (default).** No setup is needed. The server returns a fixed sample summary marked "Örnek özet (mock mod)" and never calls the AI service. Tests and CI always use this mode.

**Gemini mode.** To get real summaries:

1. Create a free API key at https://aistudio.google.com/apikey.
2. Create the settings file:
   ```bash
   cp server/.env.example server/.env
   ```
3. In `server/.env`, set `AI_MODE=gemini` and paste the key after `GEMINI_API_KEY=`.
4. Restart the server with `npm start`.
5. Log in as `ayse@test.com` or `zeynep@test.com` and click "Özet oluştur".

Only the selected week's events, tasks and observations of the child are sent, without the names of the child, the parent or the specialists.

**If the summary fails**, the card shows "AI özeti şu an oluşturulamıyor…" and the rest of the screen keeps working. The reason is written to the server terminal as `AI summary failed: …`:

| Message in the server terminal | What to do |
|---|---|
| `GEMINI_API_KEY is not set` | Add the key to `server/.env` and restart the server |
| `The AI service returned HTTP 400` or `403` | Check that the key is correct |
| `The AI service returned HTTP 404` | The model name is not available; set `GEMINI_MODEL` to a current Flash model from AI Studio |
| `The AI service returned HTTP 429` | The free quota is used up; wait a minute or switch back to `AI_MODE=mock` |
| `did not answer within … ms` | Try again, or raise `AI_TIMEOUT_MS` |

## Data

Only synthetic data created by the seed script is used. No real personal data is stored at any stage.

Uploaded documents are saved in `server/uploads/` under random file names; the folder is git-ignored. `npm run seed` removes the document records, and the files in the folder can be deleted by hand.

## Team workflow

Every change is tracked in Jira and merged through a reviewed pull request:

- Branch: `SYN-12-short-name`
- Commit: `SYN-12 Add short description`
- `main` is protected: one approving review and passing CI are required.
