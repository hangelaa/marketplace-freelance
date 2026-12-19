# Database changes

## Assignment 4
**No change to the table structure was needed.** The MVP uses the tables from `database/schema.sql` as they are
(`Users`, `UserProfiles`, `Skills`, `UserSkills`, `Categories`, `Projects`, `ProjectCategories`, `ProjectSkills`, `Proposals`).

How the schema and the backend work together:
- **CHECK on `Projects`**: description and a positive price are required even for a `Draft`, so a draft is saved with title, description and price. Categories and skills become mandatory when the project is published.
- **`UNIQUE (ProjectID, FreelancerID)` on `Proposals`** enforces one proposal per user and project; a `Withdrawn` proposal still counts, so re-submitting is impossible.
- **Filtered unique index** allows at most one `Accepted` proposal per project.
- **Triggers** (admins cannot own projects or send proposals, proposals only for open projects, accepted proposal moves the project to `In Progress`) are a second line of defence; the backend checks the same rules first and returns clear messages.
- The accept operation runs in one transaction with a row lock on the project (`UPDLOCK, HOLDLOCK`).
- SQL uses `SCOPE_IDENTITY()` instead of `OUTPUT` because the tables have triggers.

Development data: `python manage.py shell -c "from marketplace import seed_dev; seed_dev.run()"` creates demo accounts (client, two freelancers, admin), three projects and two proposals. For development only.

## Assignment 5 (`database/migration_assignment05.sql`)
Run the script in SSMS on every machine (run it again after pulling: it now also creates `Notifications`), after `schema.sql` and `seed.sql`. It is idempotent (safe to run again) and only adds things: existing rows stay valid.

| Change | Why |
|---|---|
| `CK_Projects_Status` now also allows `Submitted` and `Requested Revision` | Lifecycle: In Progress -> Submitted -> (Requested Revision <-> Submitted) -> Completed. |
| New table `ProjectMessages` (`MessageID, ProjectID, SenderID, Body, SentAt, ReadAt`) | Messages of a project workspace. `ReadAt` is NULL until the other party opens the conversation (read/unread and unread counts). |
| New table `ProjectSubmissions` (`ProjectID, VersionNumber, Description, ResultURL, SubmissionStatus, SubmittedAt, ReviewedAt, ReviewNote`) | History of deliveries and revision requests. `UNIQUE (ProjectID, VersionNumber)`; a filtered unique index allows only one `Pending Review` delivery per project. |
| New table `Reviews` (`ProjectID, ReviewerID, RevieweeID, Rating 1-5, Feedback, CreatedAt`) | `UNIQUE (ProjectID, ReviewerID)` = one review per person and project; `CHECK` keeps the rating between 1 and 5 and prevents reviewing yourself. |
| New table `Notifications` (`UserID, Kind, Title, ProjectID, ProjectTitle, CreatedAt, ReadAt`) | Optional feature 7.1: in-app notifications. `CHECK` limits `Kind` to the eight event types; `ReadAt` is NULL while unread; index on `(UserID, NotificationID)`. |

Average ratings are calculated with `AVG(Rating)` from `Reviews` (no duplicated column that could get out of sync).
Rules such as "only the two parties", "only after completion" and the lifecycle order are enforced in the backend (`marketplace/workspace.py`, `reviews.py`); the constraints above are the second line of defence.
`database/schema.sql` no longer contains the `TR_Users_HashPassword` trigger: passwords are hashed in the backend (PBKDF2), never in SQL.

The professional profile (optional feature 7.2) uses the existing `UserPortfolios` and `UserCertificates` tables from `schema.sql`; no change was needed.
Docker: `docker/init-sqlserver.sh` now applies `migration_assignment05.sql` on every start (it is idempotent) and no longer expects the removed `TR_Users_HashPassword` trigger.
