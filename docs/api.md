# Marketplace Freelance - Backend API (MVP)

Base URL: `http://127.0.0.1:8000`. All bodies and responses are JSON.

## Conventions
- **Login required** for every endpoint below (session cookie `sessionid`, see `/api/auth/*` for login/register/password reset). Without login: `401`.
- **CSRF:** every `POST`/`PUT` must send the `X-CSRFToken` header (value of the `csrftoken` cookie).
- **Roles:** an `Admin` account may browse projects but gets `403` on every action that creates or changes projects, proposals or the profile.
- **Money** is returned as a string with two decimals (`"1500.00"`). Send numbers or numeric strings.
- **Dates** use `YYYY-MM-DD` (deadline) or ISO datetime (created_at).
- **Errors:** `{"error": "message"}`; form errors also contain `"fields": {"field_name": "message"}` (status `400`).
  Other statuses: `403` not allowed, `404` not found (also used to hide other users' drafts), `409` conflicts with the current state.
- Pagination: `?page=1&page_size=10` (max 50) returns `{"results": [...], "page", "page_size", "total"}`.

## Reference data
| Method | URL | Response |
|---|---|---|
| GET | `/api/categories/` | `{"results": [{"id", "name"}]}` |
| GET | `/api/skills/` | `{"results": [{"id", "name"}]}` |

## Projects
`pricing_type` is `"Fixed"` or `"Hourly"`; `budget` is the fixed budget or the hourly rate. `status`: `Draft`, `Open`, `In Progress`, `Submitted`, `Requested Revision`, `Completed`, `Cancelled` (see the lifecycle below).

| Method | URL | Purpose |
|---|---|---|
| GET | `/api/projects/` | Open projects only. Filters (all optional, combinable): `q` (title/description), `category=<id>`, `skill=<id>`, `pricing_type=Fixed\|Hourly`, `min_budget`, `max_budget`, `sort=newest\|oldest\|budget_asc\|budget_desc`, `page`, `page_size`. Invalid values give `400`. |
| POST | `/api/projects/` | Create. Body below. `publish: true` creates it as `Open`, otherwise `Draft`. Returns `201` + project. |
| GET | `/api/projects/<id>/` | Details (drafts are visible to the owner only). |
| PUT | `/api/projects/<id>/` | Edit (owner only; only `Draft` and `Open`; price is locked once a proposal exists). |
| POST | `/api/projects/<id>/publish/` | `Draft` to `Open` (needs at least one category and one skill). |
| GET | `/api/my/projects/` | My projects with `proposal_count`, `pending_proposal_count`, `can_edit`, `can_publish`. |

Create/edit body:
```json
{"title": "...", "description": "...", "pricing_type": "Fixed", "budget": "1500",
 "deadline": "2026-12-31", "category_ids": [1], "skill_ids": [2, 3], "publish": false}
```
Project object: `id, title, description, pricing_type, budget, status, deadline, created_at, updated_at, owner{id,name}, is_owner, categories[{id,name}], skills[{id,name}]`.
The details endpoint adds `my_proposal` (`{id,status}` or null), `can_submit_proposal`, `can_edit`, and `proposal_count` (owner only).

## Proposals
`amount` is the total price for `Fixed` projects and the hourly rate for `Hourly` ones. Statuses: `Pending`, `Accepted`, `Rejected`, `Withdrawn`.

| Method | URL | Purpose |
|---|---|---|
| POST | `/api/projects/<id>/proposals/` | Submit. Body: `{"amount": "1200", "cover_letter": "...", "estimated_days": 10, "estimated_hours": "80"}` (`estimated_hours` only for Hourly, optional). Returns `201`. |
| GET | `/api/my/proposals/` | My proposals: proposal fields + `project{id,title,pricing_type,status}` + `can_withdraw`. |
| POST | `/api/proposals/<id>/withdraw/` | Withdraw my `Pending` proposal. |
| GET | `/api/projects/<id>/proposals/` | Owner review list: proposal fields + `freelancer{id,name,professional_title,bio,location,skills[]}` + `can_decide`. |
| POST | `/api/proposals/<id>/accept/` | Owner accepts: proposal `Accepted`, project `In Progress`, other `Pending` proposals `Rejected` (one transaction). |
| POST | `/api/proposals/<id>/reject/` | Owner rejects a `Pending` proposal. |

Rules enforced by the backend: only `Open` projects accept proposals; not your own project; one proposal per user and project (a withdrawn one still counts); positive amounts; only the project owner can review/accept/reject.

## Profile
| Method | URL | Purpose |
|---|---|---|
| GET | `/api/profile/` | `{first_name, last_name, email, professional_title, bio, location, skills[]}` |
| PUT | `/api/profile/` | Body: `first_name, last_name` (required), `professional_title, bio, location` (optional), `skill_ids`. Email cannot be changed. |

## Search suggestions (autocomplete)
| Method | URL | Purpose |
|---|---|---|
| GET | `/api/search/suggestions/?q=dja` | Up to 5 open project titles, 5 skills and 5 categories containing `q` (items starting with `q` come first). Returns `{"projects":[{id,title}], "skills":[{id,name}], "categories":[{id,name}]}`. Empty `q` returns empty lists. Live search = call `/api/projects/?q=` while the user types. |

## Project lifecycle
```
Draft -> Open -> In Progress -> Submitted -> Completed
  |        |                       ^  |
  v        v                       |  v
Cancelled Cancelled     Requested Revision (freelancer delivers again -> Submitted)
```
- `Draft -> Open`: publish. `Open -> In Progress`: owner accepts a proposal. `In Progress -> Submitted`: freelancer delivers.
- `Submitted -> Completed`: owner approves. `Submitted -> Requested Revision`: owner asks for changes; the freelancer delivers a new version (`Requested Revision -> Submitted`).
- `Draft`/`Open -> Cancelled`: owner cancels (pending proposals become `Rejected`). `Completed` and `Cancelled` are final: no edits, deliveries or proposals.
- Any other transition returns `409`.

## Workspace (only the owner and the accepted freelancer; everyone else gets `403`, admins too)
| Method | URL | Purpose |
|---|---|---|
| GET | `/api/my/workspaces/` | My workspaces: `project_id, title, status, my_role (client\|freelancer), other_party, agreed_amount, pricing_type, unread_messages`. |
| GET | `/api/projects/<id>/workspace/` | `project{...}`, `client{id,name}`, `freelancer{id,name,professional_title}`, `agreement{pricing_type,amount,estimated_days,estimated_hours}`, `status`, `my_role`, `actions[]`, `unread_messages`, `submissions[]` (full history). `actions` can contain `send_message`, `submit_work`, `approve`, `request_revision`, `review`. `409` if no proposal has been accepted yet. |
| POST | `/api/projects/<id>/submissions/` | Freelancer delivers work (status `In Progress` or `Requested Revision`). Body: `{"description": "...", "result_url": "https://..."}`. Returns `201` + `submission`. |
| POST | `/api/projects/<id>/approve/` | Owner approves the latest delivery; project becomes `Completed`. |
| POST | `/api/projects/<id>/request-revision/` | Owner asks for changes. Body: `{"note": "..."}` (required). |
| POST | `/api/projects/<id>/cancel/` | Owner cancels a `Draft` or `Open` project. |

Submission object: `id, version, description, result_url, status (Pending Review | Approved | Revision Requested), submitted_at, reviewed_at, review_note`.
Deliveries are links (no file upload in this version).

## Messages (same access rule as the workspace)
| Method | URL | Purpose |
|---|---|---|
| GET | `/api/projects/<id>/messages/?after_id=<id>&limit=100` | Conversation history (oldest to newest). Without `after_id`: the latest messages. With `after_id`: only newer ones (use it for polling). Messages from the other party are marked as read; the response still shows their previous state (`read_at` null = it was new). |
| POST | `/api/projects/<id>/messages/` | Send. Body: `{"body": "text up to 2000 characters"}`. Returns `201` + `message`. |
| GET | `/api/my/unread/` | `{"total": 3, "projects": [{"project_id", "unread"}]}` for the menu badge. |

Message object: `id, body, sender{id,name}, is_mine, sent_at, read_at`.

## Reviews and ratings
| Method | URL | Purpose |
|---|---|---|
| POST | `/api/projects/<id>/reviews/` | Body: `{"rating": 1-5, "feedback": "optional text"}`. Only the two parties, only when the project is `Completed` (`409` otherwise), once per person and project (`409`). The reviewee is the other party. |
| GET | `/api/projects/<id>/reviews/` | `results[]`, `my_review`, `can_review`. |
| GET | `/api/users/<id>/` | Public profile (no email): name, professional title, bio, location, skills, `rating{average,count}`, `reviews[]`, `completed_as_freelancer`, `completed_as_client`. |
| GET | `/api/profile/` | Now also contains `rating`, `reviews` and the completed counts. |

Review object: `id, project{id,title}, reviewer{id,name}, rating, feedback, created_at`.

Note: the API never returns `422`; validation errors are `400`.
