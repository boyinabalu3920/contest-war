# CONTEXT WAR — Full-Stack Implementation Checklist

Legend: `[ ]` pending · `[~]` in progress · `[x]` done · `[!]` blocked/external configuration

Last full verification: **2026-12-20 — all local checks passed**. See `output\VERIFICATION.md` for commands and results, and `output\API_REFERENCE.md` for the endpoint list.

## Phase 1 — Audit
- [x] Inspect package.json, structure, tsconfig, next config
- [x] Inspect caseRepository.ts, AppContext.tsx, types, validators, analysis/n8n route
- [x] Inspect all pages/components, demo data, test fixtures, rules panel
- [x] Identify localStorage dependencies, bugs, gaps
- [x] Write implementation plan (this checklist)

## Phase 2 — Backend foundation
- [x] `backend/` Express + TypeScript + Prisma + Zod scaffold
- [x] Config, env validation, error handling, logging, rate limiting, CORS
- [x] JWT auth middleware + ownership guards

## Phase 3 — Database
- [x] Prisma schema: users, cases, documents, document_versions, analysis_runs, activity_logs, user_settings, case_drafts, test_results, verification_rules
- [x] Migration `20261220091910_init` applied; `prisma migrate status` reports schema up to date
- [x] Seed script for verification rules (6 rules) and Docker Compose PostgreSQL definition provided
  - Local verification used the native PostgreSQL 17 service because Docker was unavailable; `backend/docker-compose.yml` remains available for containerized setup.

## Phase 4 — REST APIs
- [x] Auth (register/login/logout/me/profile/password/bootstrap)
- [x] Cases CRUD/duplicate/search/filter/sort/stats
- [x] Documents CRUD/versions/classification/secure uploads
- [x] Analysis runs + n8n integration (run, forward, save, retry, compare)
- [x] Activity/settings/drafts/test results/verification rules
- [x] Import/export/backup/restore
- [x] LocalStorage migration endpoint for all six legacy keys

## Phase 5 — n8n integration
- [x] Backend-to-n8n service (env URL, timeout, validation, failed-run tracking, retries)
- [x] `POST /api/context-war` proxies to backend `/api/analysis/forward` with the original payload contract
- [x] Candidate resume submission wired: form retains the uploaded PDF, backend forwards it as multipart to the n8n webhook
- [!] Real eligibility-analysis `N8N_URL` is not configured locally; verified only with a local mock webhook. No eligibility decision was fabricated.
- [!] Resume webhook uses the requested `webhook-test` URL; n8n test mode must be active while testing.

## Phase 6 — Frontend integration (UI unchanged)
- [x] API client + session bootstrap (`src/services/apiClient.ts`)
- [x] AppContext switched to backend-backed state with LocalStorage fallback and loading/error handling
- [x] Analysis route proxies to backend
- [x] Testing Center/export/migration wired
- [x] Existing routes, components, interfaces, and `AnalysisRun` shape preserved

## Phase 7 — Persistence audit & fixes
- [x] Relational persistence, transactions, ownership checks, no stale/duplicate state
- [x] Case-insensitive duplicate case IDs rejected
- [x] Case deletion prunes dependent runs
- [x] Failed analyses recorded as failures, never converted into successes

## Phase 8 — LocalStorage migration
- [x] Validate all six legacy keys, safe import, no destructive overwrite
- [x] Source data preserved; duplicates skipped; transaction rollback on invalid payloads
- [x] Corrupt JSON backed up to `<key>__corrupt_backup` and left intact

## Phase 9 — Security/reliability
- [x] bcrypt password hashing, JWT auth, role guards, per-user ownership checks
- [x] Zod validation, upload MIME/size checks, rate limits, CORS, redacted request logs
- [x] Common async Express error handling added (no unhandled rejections/timeouts on validation errors)
- [!] Rotate development `JWT_SECRET` and `BOOTSTRAP_PASSWORD` before any deployment.

## Phase 10 — Import/export/backup/restore
- [x] Transactional JSON import/export; object and legacy-array test-result shapes accepted
- [x] Fresh export round-trips through import with duplicates skipped

## Phase 11 — Tests & verification
- [x] Backend integration suite: 21 tests, 21 passed (includes 2 resume-webhook tests)
- [x] Frontend persistence suite: 13 tests, 13 passed
- [x] Backend and frontend typecheck, lint, and production builds passed
- [x] Live DB + backend restart persistence verification passed
- [x] End-to-end smoke: frontend, backend health, case CRUD, n8n proxy, failed-run recording, export, restart persistence

## Phase 12 — Config/deployment
- [x] `backend/.env.example`, `backend/docker-compose.yml`, `output/API_REFERENCE.md`, Windows npm/node-direct commands documented in `VERIFICATION.md`
- [!] Update `CORS_ORIGIN` for the deployed frontend domain.

## Phase 13 — Acceptance
- [x] Final report with actual results and remaining configuration (`VERIFICATION.md` + this file)

## Remaining configuration before production
- [!] `N8N_URL` — set a real workflow webhook in `backend/.env`; local verification used `http://127.0.0.1:4100/webhook` mock only.
- [!] `JWT_SECRET`, `BOOTSTRAP_PASSWORD`, and `N8N_API_KEY` — replace local development values.
- [!] `CORS_ORIGIN` — set to the real deployed frontend origin.
- [!] `RECRUITMENT_WEBHOOK_URL` — set to the production n8n webhook when leaving test mode. Code defaults to the local `webhook-test` URL you requested.
