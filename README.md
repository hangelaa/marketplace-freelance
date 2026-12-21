# Freelance Marketplace (Peyvand)

A freelancing marketplace web application where clients post projects, freelancers send proposals, and the two sides then work together in a private project workspace: messaging, delivery, revision requests, completion, and mutual reviews.

This project is developed as part of the **Software Engineering Lab** course.

| Layer    | Technology                                                           |
| -------- | -------------------------------------------------------------------- |
| Database | Microsoft SQL Server (2012 or later), database `FreelanceMarketplaceDB` |
| Backend  | Django 5 (JSON API, raw parameterized SQL, session auth + CSRF), Django Channels + Daphne for WebSocket |
| Frontend | Next.js 16 / React 19, Persian RTL, responsive                       |

## Features

### Accounts, projects and proposals (assignments 1–4)

- Registration, login/logout, password reset (rate-limited), PBKDF2 password hashing in the backend.
- Clients create, edit, publish (`Draft → Open`) and cancel projects with fixed or hourly pricing.
- Freelancers browse open projects with **live search**, **autocomplete** suggestions (projects, skills, categories), and filters for category, skill, pricing type, budget range and sort order.
- Freelancers submit one proposal per project; clients review, accept (atomic: the other pending proposals are rejected) or reject.

### Assignment 5: workspace, collaboration and lifecycle

| Requirement | Where |
| --- | --- |
| **Project workspace**: project info, client and selected freelancer, agreed amount/rate, estimated time, status, messages, delivery history, role- and status-based actions | `/workspaces/<id>/` · `backend/marketplace/workspace.py` |
| **Messaging**: text messages, sender and time, stored in DB, history, read/unread, unread counts (sidebar badge and per project) | `backend/marketplace/messaging.py` |
| **Submission and revision**: description and result link, date, status; client approves (with confirmation) or requests a revision with a note; every version is kept | `ProjectSubmissions` table |
| **Lifecycle**: `Draft → Open → In Progress → Submitted → (Requested Revision ↔ Submitted) → Completed`, `Draft/Open → Cancelled`; any other transition returns `409` | `TRANSITIONS` in `workspace.py` |
| **Ratings and reviews**: 1–5 plus feedback and date, only after completion, once per party, only the two parties; average rating and received reviews on profiles | `backend/marketplace/reviews.py` |
| **Access control**: only the owner and the selected freelancer can open the workspace, messages and deliveries (others, including admins, get `403`); every rule is enforced in the backend | all endpoints |

### Optional features

- **Notifications (7.1)**: in-app notifications for a new proposal, an accepted or rejected proposal, a new message, a delivery, a revision request, completion and a new review. Includes a notifications page (`/notifications/`), an unread badge in the sidebar, and marking one or all as read.
- **Professional profile (7.2)**: portfolio items and certificates (add/delete on your own profile, shown on public profiles), location, skills, number of completed projects, and rating summary.
- **Real-time messaging and notifications (7.3)**: a WebSocket connection (Django Channels, `ws://<backend>:8000/ws/`) pushes new messages, read receipts, notifications and workspace status changes to the browser with no page reload. The browser reconnects automatically, and falls back to slow polling only while the socket is down.

Deliveries are links. File upload is not implemented, so the file-size, file-type and file-access rules do not apply.

## Database

Tables from `database/schema.sql`: `Users`, `AdminAccounts`, `UserProfiles`, `Skills`, `UserSkills`, `Categories`, `UserPortfolios`, `UserCertificates`, `Projects`, `ProjectCategories`, `ProjectSkills`, `Proposals`.

Added by `database/migration_assignment05.sql`: `ProjectMessages`, `ProjectSubmissions`, `Reviews`, `Notifications`, plus the `Submitted` and `Requested Revision` project statuses. See [docs/database-changes.md](docs/database-changes.md) for the reasoning behind each change.

Key constraints: one proposal per freelancer and project, at most one accepted proposal per project (filtered unique index), at most one pending delivery per project, one review per person and project, rating `CHECK 1–5`. Triggers act as a second line of defence behind the backend checks.

## Running the project

### 1. Database

**Option A, Docker** (SQL Server 2022 + backend):

```bash
cp docker.env.example .env      # then replace every value with a generated secret
docker compose up -d --build
```

On first start, `db-init` creates the database from `schema.sql`. On every start it applies the two idempotent migrations listed below.

**Option B, existing SQL Server (SSMS)**: create `FreelanceMarketplaceDB`, then run in order:

1. `database/schema.sql`
2. `database/seed.sql` (optional sample data)
3. `database/migration_assignment05.sql` (**required** for the workspace, messages, reviews and notifications; safe to re-run)
4. `database/migration_dashboard_preference.sql` (required before starting the updated authentication backend)

### 2. Backend

```bash
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd backend
# backend/.env: DJANGO_SECRET_KEY, DB_HOST, DB_USER, DB_PASSWORD (see config/settings.py)
python manage.py migrate        # Django session tables only
python manage.py shell -c "from marketplace import seed_dev; seed_dev.run()"   # demo accounts (dev only)
python manage.py runserver 127.0.0.1:8000   # Daphne (ASGI): serves HTTP and WebSocket /ws/
```

Demo accounts created by `seed_dev` (password `Demo-Pass-2026!`): `demo.client@marketplace.local`, `demo.freelancer@marketplace.local`, `demo.freelancer2@marketplace.local`, `demo.admin@marketplace.local`.

### 3. Frontend

```bash
cd frontend
npm ci
npm run dev        # http://127.0.0.1:3000
```

### Tests

```bash
cd backend
DB_ENGINE=sqlite DJANGO_SECRET_KEY=test python manage.py test   # 93 tests, no SQL Server needed
cd ../frontend
npm run typecheck && npm run lint && npm test
```

The backend tests cover the full lifecycle, access control, illegal transitions, duplicate reviews, messaging, notifications and the profile additions.

## Demo scenario (assignment 5, section 12)

1. Log in as the client, create and publish a project (`/my/projects/new/`).
2. Log in as each freelancer and submit a proposal (`/projects/<id>/`).
3. As the client, accept one proposal. The other proposal is rejected automatically, and both freelancers get a notification.
4. The client and the selected freelancer open `/workspaces/<id>/`.
5. The other freelancer opening the same URL gets **403, access denied**.
6. Both sides exchange messages; unread badges and read receipts update.
7. The freelancer delivers work (description + link).
8. The client requests a revision with a note.
9. The freelancer delivers version 2.
10. The client approves after a confirmation dialog.
11. The project becomes **Completed**.
12. Both sides leave a rating and feedback, which appear on the profiles (`/users/<id>/`).
13. A second review, another delivery, or any other illegal status change is rejected with `409`.

## Documentation

- [Requirements analysis](docs/requirements.md)
- [API reference](docs/api.md)
- [Database changes](docs/database-changes.md)
- [Frontend notes](frontend/README.md)

## Team members

- Hana Hatami — GitHub: [hangelaa](https://github.com/hangelaa)
- Matin Sadeghi — GitHub: [Matin-sadeghi](https://github.com/Matin-sadeghi)
- Hossein Ahmadian — GitHub: [Hossein-Ahmadian](https://github.com/hsn827613)

## Project management

- Jira board: [Freelance Marketplace project board](https://hatamihaana188.atlassian.net/jira/software/projects/SCRUM/boards/1)
