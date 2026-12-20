# Context War — Backend REST API Reference

Base URL (local): `http://localhost:4000/api`

All endpoints except `/api/health` and `/api/auth/bootstrap` require:

```http
Authorization: Bearer <JWT>
```

The existing UI obtains its JWT automatically via `POST /api/auth/bootstrap`; no login screen was added. Write routes for verification rules additionally require a `REVIEWER` or `ADMIN` role.

## Health

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Liveness plus PostgreSQL connectivity check |

## Auth and users

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create user (rate limited) |
| POST | `/api/auth/login` | Exchange email/password for JWT |
| POST | `/api/auth/bootstrap` | Idempotent local bootstrap identity for the UI |
| POST | `/api/auth/logout` | Authenticated logout |
| GET | `/api/auth/me` | Current user |
| PATCH | `/api/auth/profile` | Update display name |
| POST | `/api/auth/password` | Change password |

## Cases

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/cases` | List with `search`, `sort`, `order` query params |
| GET | `/api/cases/stats` | Per-user counts/statistics |
| POST | `/api/cases` | Create case with nested documents |
| GET | `/api/cases/:caseId` | Get one case (case-insensitive ID lookup) |
| PATCH | `/api/cases/:caseId` | Update case fields |
| DELETE | `/api/cases/:caseId` | Delete case and dependent records |
| POST | `/api/cases/:caseId/duplicate` | Copy case for the requesting user |

## Documents and versions

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/documents/all` | All documents owned by the user |
| GET | `/api/documents/case/:caseId` | Documents for a case |
| POST | `/api/documents/case/:caseId` | Create document on a case |
| POST | `/api/documents/upload/:caseId` | Multipart upload (`file` + `metadata` fields) |
| GET | `/api/documents/:docId` | Get document |
| PATCH | `/api/documents/:docId` | Update document (creates a version) |
| DELETE | `/api/documents/:docId` | Delete document |
| GET | `/api/documents/:docId/versions` | Version history |
| GET | `/api/documents/:docId/download` | Download stored file |

## Analysis and n8n

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/analysis` | Runs for the user; `?caseId=` filters |
| POST | `/api/analysis/run` | Send payload to n8n and persist the run |
| POST | `/api/analysis/forward` | Forward-only contract used by the Next.js `/api/context-war` proxy |
| POST | `/api/analysis/save` | Upsert a client-built run (`userId` + `runId`) |
| GET | `/api/analysis/compare` | Compare stored runs |
| GET | `/api/analysis/:runId` | Get one run |
| POST | `/api/analysis/:runId/retry` | Retry a failed/invalid run |

Failed or invalid upstream responses are persisted with their real status; they are never reported as successful decisions.

## Settings, drafts, activity, test results, rules

| Method | Path | Purpose |
| --- | --- | --- |
| GET / POST | `/api/data/activity` | List / append activity events |
| PATCH | `/api/data/activity/read-all` | Mark all activity read |
| PATCH | `/api/data/activity/:eventId/read` | Mark one event read |
| DELETE | `/api/data/activity/:eventId` | Delete one event |
| GET / PUT / DELETE | `/api/data/settings` | User settings |
| GET | `/api/data/drafts` | List drafts |
| GET / PUT / DELETE | `/api/data/drafts/:key` | Draft with `If-Match` optimistic concurrency on PUT |
| GET / PUT | `/api/data/test-results` | List / replace test results |
| POST | `/api/data/test-results/reset` | Reset test results |
| PUT / DELETE | `/api/data/test-results/:testId` | Save / delete one result |
| GET | `/api/data/rules` | Verification rules; `?active=true` filter |
| GET | `/api/data/rules/:code/history` | Rule version history |
| POST | `/api/data/rules` | Create rule (reviewer/admin) |
| PATCH | `/api/data/rules/:code` | Update rule (reviewer/admin) |
| DELETE | `/api/data/rules/:code` | Delete rule (admin) |
| POST | `/api/data/score` | Real scoring computation for the Testing Center |

## Import, export, migration, reset

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/data/export` | Download JSON backup |
| POST | `/api/data/import` | Validate and import/merge a backup transactionally |
| POST | `/api/data/migrate` | Safe one-time migration from the six `context_war_*_v1` legacy keys |
| POST | `/api/data/clear-demo` | Clear seeded demo data for the requesting user |
| POST | `/api/data/reset` | Remove only the requesting user's workspace data |

Legacy keys recognized by migration: `context_war_cases_v1`, `context_war_runs_v1`, `context_war_activity_v1`, `context_war_settings_v1`, `context_war_case_draft_v1`, `context_war_test_results_v1`.

## Recruitment resume submission

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/recruitment/submit` | Multipart submission of candidate details and the raw PDF resume to the n8n webhook |

Multipart fields: `case_id`, `student_name`, `company_name`, `drive_name`, `question`, `resume` (PDF file). The backend adds `candidate_name`, `user_id`, and `submitted_at` before forwarding. The webhook URL is server-side configuration (`RECRUITMENT_WEBHOOK_URL`); it is never returned to the browser.

This endpoint is separate from the eligibility-analysis integration (`N8N_URL` / `/api/analysis/forward`).

## Configuration

Copy `backend/.env.example` to `backend/.env`. Variable names you may need to set: `JWT_SECRET`, `BOOTSTRAP_PASSWORD`, `CORS_ORIGIN`, `N8N_URL`, `RECRUITMENT_WEBHOOK_URL`. Do not commit real secret values.
