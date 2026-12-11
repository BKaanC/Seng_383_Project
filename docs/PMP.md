# Project Management Plan (PMP)

> The purpose of this PMP is to practice planning and tracking work in Jira. Keep it short: most of the content is a summary of what you set up in Jira.
> Keep this file at `docs/PMP.md`. Each section is one Jira epic (PMP-1 … PMP-6); mark the epic Done when the section is complete.
> Save screenshots in `docs/img/`.

| Section | Content | Required by |
|---|---|---|
| PMP-1 | Project, Jira setup, team and roles | Week 6 |
| PMP-2 | Work packages (epics) and sprint plan | Week 6 |
| PMP-3 | Progress review: mid-term (v0.1) | Mid-term evaluation (Week 8 / 9) |
| PMP-4 | Progress review: v0.2 | Week 10 |
| PMP-5 | Progress review: final (v1.0) | Final evaluation |
| PMP-6 | Retrospective | Final evaluation |

---

## PMP-1. Project and Team

### Project and Jira Setup

**Project in one sentence:** A web-based decision support platform that brings a child's parent and specialists (teachers, psychologists, doctors, coaches) together around one shared weekly schedule, task list and record of observations, with an AI-generated, role-based weekly summary that supports but never makes decisions.  
**Jira project key:** SYN  
**Jira board link:** https://team-synergy.atlassian.net/jira/software/projects/SYN/boards/1  
**GitHub repository:** https://github.com/BKaanC/Seng_383_Project (connected to Jira with the GitHub for Jira app)  
**Team:** Synergy · Group G-4 · Section 2

### Team and Roles

| Name | Jira / GitHub username | Role |
|---|---|---|
| Bekir Kaan Çalışkan | Bekir Kaan Çalışkan / BKaanC | Project Manager (team contact person), Tester, Developer |
| Aleyna Tanrıverdi | Aleyna Tanrıverdi / alynatanrvrdi66 | Project Manager, Tester, Developer |
| Irmak Konak | Irmak Konak / irrmak | Project Manager, Tester, Developer |

**Working agreement:**

- Every task in Jira belongs to an epic and has exactly one assignee.
- Every branch and commit message starts with the Jira issue key (e.g., branch `SYN-12-login-validation`, commit `SYN-12 Add login form validation`).
- The `main` branch is protected: changes are merged only through pull requests reviewed and approved by another team member, after CI passes.
- A task is moved to Done only after its work is merged into `main`.

---

## PMP-2. Plan

### Work Packages (Epics)

Development is split by module, so every member works on both frontend and backend. The team uses one-week sprints (Monday–Sunday). Section 2 has class on Mondays, so each in-class milestone is reached by the end of the sprint before it. Task counts are taken from Jira on 6 December 2026 and are updated at the end of each sprint. Five cross-module tasks have no epic: the Playwright setup (SYN-34), the end-to-end tests for the critical flows (SYN-54), the access check on the tasks and stats routes (SYN-67) and the two releases (SYN-44, SYN-70).

| Epic | Owner | Number of tasks | Planned sprint(s) |
|---|---|---|---|
| PMP-1 – Project, Jira setup, team and roles | Bekir Kaan Çalışkan | 1 | Sprint 1 |
| PMP-2 – Work packages and sprint plan | Bekir Kaan Çalışkan | 1 | Sprint 2 |
| PMP-3 – Progress review: mid-term (v0.1) | Bekir Kaan Çalışkan | 1 | Sprint 4 |
| PMP-4 – Progress review: v0.2 | Bekir Kaan Çalışkan | 1 | Sprint 5 |
| PMP-5 – Progress review: final (v1.0) | Bekir Kaan Çalışkan | 1 | Sprint 7 |
| PMP-6 – Retrospective | Bekir Kaan Çalışkan | 0 | Sprint 8 |
| SRS – Software requirements specification | Bekir Kaan Çalışkan (each member writes own modules) | 6 | Sprint 2 (first), Sprint 7 (final) |
| DESIGN – Software design document | Bekir Kaan Çalışkan (each member writes own modules) | 1 | Sprint 2 (first), Sprint 7 (final) |
| M1 – Login and roles | Aleyna Tanrıverdi | 4 | Sprint 2–5 |
| M2 – Linking specialists | Aleyna Tanrıverdi | 5 | Sprint 5–6 |
| M3 – Weekly schedule | Irmak Konak | 10 | Sprint 1–2, Sprint 3–5 |
| M4 – Tasks | Bekir Kaan Çalışkan | 3 | Sprint 4–5 |
| M5 – Specialist entries | Irmak Konak | 4 | Sprint 7 |
| M6 – Documents | Aleyna Tanrıverdi | 2 | Sprint 7–8 |
| M7 – Weekly statistics | Bekir Kaan Çalışkan | 2 | Sprint 6 |
| M8 – Role-based AI summary | Irmak Konak | 3 | Sprint 7 |

**Cross-module responsibilities:**

- Aleyna Tanrıverdi: backend foundation, authentication (JWT) and access-control middleware used by all modules.
- Irmak Konak: frontend foundation (React client); AI integration with the Gemini API, including the mandatory mock mode.
- Bekir Kaan Çalışkan: CI pipeline and end-to-end test setup (Playwright); team contact and PMP.

**AI provider:** Gemini API (free tier, Flash models). GitHub Models, the other option in the assignment, was retired by GitHub on 30 July 2026.

### Sprint Plan

| Sprint | Weeks | Sprint goal | Ends with |
|---|---|---|---|
| Sprint 1 | Week 4 (19–25 Oct) | Jira and repository setup, PMP-1, React client skeleton | Jira connected to GitHub, PMP-1 done |
| Sprint 2 | Week 5 (26 Oct–1 Nov) | Express server and SQLite skeleton, SRS and SDD templates, module split; walking skeleton, SRS and SDD first version, PMP-2 | Walking skeleton (v0.0), shown in class on 2 Nov (Week 6) |
| Sprint 3 | Week 6 (2–8 Nov) | M1 login and roles (JWT); start of M2, M3 and M4 | M1 working end to end |
| Sprint 4 | Week 7 (9–15 Nov) | M1 login and roles; M3 weekly schedule and M4 tasks in progress; PMP-3 | M1 login in `main`, PMP-3 done |
| Sprint 5 | Week 8 (16–22 Nov) | Finish M1–M4 (including M2); first end-to-end test running in CI; PMP-4 | Release v0.1 (M1–M4), mid-term demo in class on 23 Nov (Week 9) |
| Sprint 6 | Week 9 (23–29 Nov) | Finish M2 (list and unlink, child access check, linking screen) and connect M3 and M4 to the access check; M5–M8 development; end-to-end tests for 3 critical flows | M2 complete, M5–M8 in progress |
| Sprint 7 | Week 10 (30 Nov–6 Dec) | Release v0.2 (M1–M8), end-to-end tests for 3 critical flows, SRS and SDD final, PMP-5 | Release v0.2 (M1–M8), Week 10 |
| Sprint 8 | Week 11 (7–13 Dec) | Finish M6 (documents screen), event edit and delete (FR-M3-06), PMP-6 | M6 complete, PMP-6 done |
| Sprint 9 | Week 12 (14–20 Dec) | An end-to-end test for each of M1–M8, final report with the demo video link, peer review | Release v1.0; final evaluation in the lab on 21 Dec (Week 13) |

---

## PMP-3. Progress Review: Mid-term (v0.1)

Review at the end of Sprint 4 (15 November 2026, Week 7). Statuses are taken from Jira; an item is Done when its pull request is merged into `main`.

**Jira board screenshot:** ![Sprint 4 board](img/pmp3-sprint4-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| PMP-1 – Project, Jira setup, team and roles | Complete (Sprint 1) | Done |
| PMP-2 – Work packages and sprint plan | Complete (Sprint 2) | Done |
| PMP-3 – Progress review: mid-term (v0.1) | Complete (Sprint 4) | Done |
| SRS – Software requirements specification | First version and module reviews (Sprints 2–3) | Done (final version in Sprint 7) |
| DESIGN – Software design document | First version (Sprint 2) | Done for the first version; updated for the new data model in Sprint 4 |
| M1 – Login and roles | Working end to end (Sprint 3) | In progress: login API, JWT and login screen are in `main`; logout and route protection remain |
| M2 – Linking specialists | Working (Sprint 4) | Not started |
| M3 – Weekly schedule | Working (Sprint 4) | In progress: list, add and weekly filter of events are in `main`; weekly schedule screen in review |
| M4 – Tasks | Working (Sprint 4) | Not started |
| Test infrastructure (Playwright) | First end-to-end test in CI (Sprint 5) | Not started |

**Changes to the plan:**

- **M1 moved one sprint later.** Sprint 3 delivered the SRS module reviews (SYN-27, SYN-30) and a fix for the development proxy on Windows (SYN-31), but M1 development started only at the end of the sprint. M1's backend and login screen were merged in Sprint 4. M2 and M4 depend on M1 for login and access checks, so they move to Sprint 5, which is now used to finish M1–M4 for the v0.1 demo on 23 November.
- **Data model.** Children are stored in the `users` table (role `child`, `parent_id`) instead of a separate CHILD table, because every child also logs in. Every `child_id` is the child's `users.id`. The SDD was updated (SYN-35).
- **API paths.** Login uses `POST /api/login` and `GET /api/me`; the SDD API table was updated to match.
- **Smaller tasks.** From Sprint 4, each member creates their own Jira tasks and splits module work into tasks of half a day to one day.
- **Merge method.** From Sprint 4, pull requests are merged with "Rebase and merge" or "Create a merge commit" instead of "Squash and merge", so each commit appears in `main` under its author.
- **PMP schedule.** Aligned with the course plan: PMP-3 in Week 7, PMP-4 in Week 8, PMP-5 in Week 10 and PMP-6 in Week 11 (see the sprint plan above).

---

## PMP-4. Progress Review: v0.2

Review at the end of Sprint 5 (22 November 2026, Week 8), the day before the v0.1 demo in class. Statuses are taken from Jira; an item is Done when its pull request is merged into `main`.

**Jira board screenshot:** ![Sprint 5 board](img/pmp4-sprint5-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| PMP-4 – Progress review | Complete (Sprint 5) | Done |
| SRS / DESIGN | First version, updated for the data model in Sprint 4 | Done for now; final versions in Sprint 7 |
| M1 – Login and roles | Complete for v0.1 | Done: login, JWT, login screen, logout and role-based route protection |
| M2 – Linking specialists | Complete for v0.1 | In progress: `specialist_links` table and the link endpoint (`POST /api/children/:childId/specialists`) are in `main`; list and unlink, the child access check and the linking screen remain |
| M3 – Weekly schedule | Complete for v0.1 | Done: weekly schedule screen, add event form, week filter, seed events in the current week |
| M4 – Tasks | Complete for v0.1 | Done: tasks API and task list screen (assign, list, mark done) |
| Test infrastructure | First end-to-end test running in CI | Done: Playwright tests for login and the weekly schedule run in GitHub Actions on every pull request |
| M5–M8 | Start in Sprint 5 | Not started |

**Changes to the plan:**

- **M2 is not complete in v0.1.** M2 development started only in Sprint 5 because M1, which it depends on, was finished late (see PMP-3). The table and the link endpoint are done; listing and unlinking, the child access check (FR-M2-05) and the linking screen move to Sprint 6. Until the access check is added, specialists can see every child's schedule and tasks; M3 and M4 will use the access check as soon as it is merged.
- **M5–M8 start one sprint later.** Sprint 5 was used to finish M1, M3 and M4 and to set up the end-to-end tests. M5–M8 start in Sprint 6 together with the rest of M2.
- **Merge method.** Pull requests are merged with "Rebase and merge" so each commit stays in `main` under its author; a pull request whose branch contains a merge from `main` uses "Create a merge commit".

---

## PMP-5. Progress Review: Final (v1.0)

Following the course schedule, this section is the progress review for Release v0.2 at the end of Sprint 7 (6 December 2026, Week 10). The final state at v1.0 is recorded in the final report. Statuses are taken from Jira; an item is Done when its pull request is merged into `main`.

**Jira board screenshot** (backlog view of Sprint 7, all 14 tasks Done): ![Sprint 7 board](img/pmp5-sprint7-board.png)

| Epic | Planned for this point | Status (Done / In progress / Not started) |
|---|---|---|
| PMP-5 – Progress review | Complete (Sprint 7) | Done |
| SRS / DESIGN | Final versions (Sprint 7) | Done: SRS and SDD marked final; every member reviewed their own modules (SYN-55, SYN-66) |
| M1 – Login and roles | Complete | Done |
| M2 – Linking specialists | Complete | Done: list and unlink, the linking screen and `requireChildAccess`, now used by the events, tasks, statistics, observations and summary routes |
| M3 – Weekly schedule | Complete | Done for v0.2: events are protected by the child access check; event edit and delete (FR-M3-06, Should) move to Sprint 8 |
| M4 – Tasks | Complete | Done: assign, list, mark done, form messages, access check |
| M5 – Specialist entries | Complete | Done: add, list and edit own observations, observation screen |
| M6 – Documents | Complete | In progress: the API is complete in `main` (upload of PDF, JPEG and PNG up to 5 MB, list and download, SYN-68 and SYN-69); the documents screen moves to Sprint 8 |
| M7 – Weekly statistics | Complete | Done: completion rate in total and by area, statistics screen |
| M8 – Role-based AI summary | Complete | Done: AI module with mock mode, role-based summary endpoint, summary card with the "AI-generated" label and source links |
| Test infrastructure | End-to-end tests for 3 critical flows | Done: Flow 1 (task), Flow 2 (unlink) and Flow 3 (AI summary) run in CI on every pull request; backend branch coverage is above 90% |

**Changes to the plan:**

- **M6 is not complete in v0.2.** M6 started in Sprint 7 after M2, which Aleyna also owns, was finished. The upload, list and download API is done; the documents screen moves to Sprint 8.
- **Final evaluation moved.** The course moved the final evaluation to 21 December (Week 13), so the plan gets a Sprint 9 (Week 12) for Release v1.0, an end-to-end test for each module and the peer review; Sprint 8 (Week 11) finishes M6 and the remaining Should requirements and delivers PMP-6.
- **Access check on all child routes.** M3, M4, M7, M5 and M8 now use the shared `requireChildAccess` middleware from M2 (SYN-60, SYN-67), so an unlinked specialist gets 403 everywhere; the temporary "specialists are allowed" rules were removed.
- **Seed data in the current week.** Events, tasks and observations are placed in the current week whenever the seed runs, so the demo always shows data in the schedule, statistics and AI summary.

---

## PMP-6. Retrospective

Written at the end of Sprint 8 (Week 11), looking back at Sprints 1–8.

**What worked well in using Jira:**

- **Issue keys everywhere.** Every branch, commit and pull request starts with the Jira key (for example `SYN-67-access-check-tasks-stats`), so each task shows its pull requests and commits in Jira's development panel. When we wrote a PMP or checked a teammate's work, we could go from a task to its code in one click.
- **Sprint goals taken from the course schedule.** Each one-week sprint used the week's deliverable as its goal (Sprint 7: "Release v0.2 (M1–M8), E2E tests for 3 critical flows, SRS and SDD final, PMP-5"). Everyone knew what had to be in `main` by the end of the week, and the sprint review became the next PMP.
- **Done means merged.** A task moved to Done only after its pull request was reviewed, passed CI and was merged into `main`. The board showed what was really finished, not what was "almost ready", and the PMP status tables could be filled straight from Jira.
- **One epic per module with one owner.** The epic list matched the module split (M1–M8 plus PMP, SRS and DESIGN), so the progress of each module and each member was visible at a glance.
- **Members create their own tasks.** From Sprint 4, each member split their module into tasks of half a day to one day and created them in Jira. Work became easier to review in small pull requests, and every member's contribution is visible under their own name.

**What we would do differently:**

- **Start module work at the beginning of the sprint.** M1 slipped from Sprint 3 to Sprint 4, and several pull requests for v0.2 were merged on the evening of the deadline (6 December). Next time we would set an internal deadline two days before the course deadline and keep the last days for review and fixes.
- **Create all tasks at sprint planning.** At the start of Sprint 7, M6 and M8 had no tasks in Jira, so the risk was only noticed in the middle of the week. Every module planned for a sprint should have at least one task on the first day.
- **Move tasks as soon as the pull request is merged.** Some merged tasks stayed in "İncelemede" (In Review) for days until someone noticed. A Jira automation rule (pull request merged → Done) would keep the board correct without reminders.
- **Estimate the tasks.** We did not use story points, so the board always showed "Tahmin: 0/0" and we could not measure velocity. Simple estimates (1, 2 or 3 points) would have helped us see early when a sprint was too full.
- **Keep every task under an epic.** Five cross-module tasks (test infrastructure, releases and the access check) had no epic. A "Testing and releases" epic would have kept the working agreement for all tasks.
- **Take the board screenshot before closing the sprint.** Sprint 6 was closed before anyone took a screenshot, and the PMP-5 screenshot needed a separate pull request after the release. A fixed "screenshot, then close" step at the end of each sprint would avoid this.
