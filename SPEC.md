# SPEC.md — MalEsep

> Source of truth for AI coding agents (Claude Code etc.). Human-readable version: `MalEsep_спецификация.docx`. Both describe the same decisions; if they diverge, update both.
> Code, identifiers, commits: English. UI strings: Kazakh (`kk`) and Russian (`ru`) only via i18n files.

## 1. Goal

Offline-first PWA for family and small farms in Kazakhstan to manage livestock **without mandatory ear tags**: group and individual herd records, breeding calendar with in-app reminders (push later), manual finance/feed dashboard, video/photo headcount (CV), and a safe vet reference with triage. Educational project (learn FastAPI backend + AI engineering) with startup potential. Android app comes later; the backend must serve both.

## 2. Stack

| Layer | Choice |
|---|---|
| Backend | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.x (async) + Alembic |
| DB | PostgreSQL 16, `pgvector` extension (stage 4) |
| Worker | Same codebase, separate process (`python -m app.worker`); queue = `jobs` table polled with `SELECT … FOR UPDATE SKIP LOCKED` |
| CV | OpenCV, YOLO detector behind `Detector` protocol, ByteTrack + line-zone counting via `supervision` |
| Auth providers | Phone/password; Google Sign-In (ID token verified with Google public keys). Telegram login/bot — later (§8) |
| Notifications | In-app notification center now; Web Push in the PWA task; FCM when the Android app arrives |
| LLM | Provider-agnostic client (`LLM_PROVIDER=groq|gemini`), used only for retrieval + explanation over the verified reference |
| Frontend | React 18 + Vite + TypeScript, React Router 7, Tailwind + shadcn/ui, TanStack Query, i18next, Recharts, Dexie (IndexedDB), Workbox service worker |
| Infra | Docker Compose (`api`, `worker`, `db`, `web`); stage-1 hosting: own PC + Cloudflare Tunnel or Oracle Cloud Always Free (ARM) |
| Quality | Backend: ruff (lint + format), mypy, pytest + httpx. Frontend: ESLint, Prettier, Vitest |

Licensing note: Ultralytics YOLO is AGPL-3.0. Repo stays public/open-source during the educational phase. All detector usage goes through `app/cv/detector.py::Detector` so it can be swapped for an Apache-2.0 model.

## 3. Repository layout

```
malesep/
├── SPEC.md
├── docker-compose.yml
├── .env.example
├── backend/
│   ├── pyproject.toml
│   ├── alembic/
│   └── app/
│       ├── main.py              # FastAPI app factory
│       ├── config.py            # pydantic-settings
│       ├── db.py
│       ├── auth/                # JWT, passwords, Google sign-in
│       ├── farms/               # farms, memberships, invites, roles
│       ├── herd/                # groups, animals, events, categories
│       ├── breeding/            # cycles, expected-birth windows
│       ├── reminders/           # scheduling + delivery channels (in-app now, push later)
│       ├── finance/             # entries, feed stock, norms, dashboard
│       ├── sync/                # offline push/pull
│       ├── counting/            # count jobs API
│       ├── cv/                  # detector, tracker, counting modes
│       ├── vet/                 # reference articles, triage, RAG
│       ├── audit/
│       └── worker.py
│   └── tests/
├── web/
│   ├── package.json
│   └── src/
│       ├── app/                 # routes, layout
│       ├── features/            # herd, breeding, finance, counting, vet, farm
│       ├── offline/             # Dexie db, outbox, sync engine
│       ├── i18n/{kk,ru}.json
│       └── components/
└── ml/
    ├── notebooks/               # Kaggle/Colab training notebooks
    ├── data/README.md           # labeling instructions (CVAT / Label Studio), no raw data in git
    └── weights/README.md        # where weights live; weights not committed
```

## 4. Data model

All PKs are UUID (client-generated allowed). All farm-owned tables have `farm_id` and **every query is scoped by farm membership**. Timestamps stored in UTC; farm has `timezone` (default `Asia/Almaty`). Money: integer tenge (`amount_kzt`).

| Table | Key columns |
|---|---|
| `users` | id, name, phone (nullable, unique, normalized `+7XXXXXXXXXX`), google_sub (nullable, unique), telegram_id (nullable, unique; reserved for later), password_hash (nullable, argon2), lang (`kk`/`ru`), created_at |
| `refresh_tokens` | id (= JWT `jti`), user_id, expires_at, revoked_at (nullable), created_at — rotated on every refresh; a replaced token returns the same successor again until that successor is used (lost response on a bad connection); revoked on logout |
| `farms` | id, name, region, timezone, created_at |
| `memberships` | user_id, farm_id (composite PK), role (`owner`/`admin`/`member`), created_at; exactly one `owner` per farm (enforced by a partial unique index) |
| `invites` | code (8 chars, no look-alike characters), farm_id, role (`admin`/`member`), created_by, expires_at, used_by, used_at, created_at |
| `species_config` (reference data, filled by migrations) | species (PK; `sheep`/`goat`/`cattle`/`horse`/`camel`), gestation_min_days, gestation_max_days, weaning_age_months, categories JSONB: [{code, sexes[], from_months, to_months (nullable)}], covering every sex and age without gaps |
| `herd_groups` | id, farm_id, species, name, mode (`individual`/`aggregate`), archived |
| `group_counts` | group_id, category (e.g. `ewe`, `lamb`, `ram`, `wether`), count — maintained by events for `aggregate` groups |
| `animals` | id, farm_id, group_id, species, sex (`female`/`male`/`castrated`), birth_date, birth_date_estimated, tag_number (nullable), name (nullable), color_mark, photo_key, mother_id, father_id, status (`active`/`sold`/`dead`/`lost`) |
| `events` | id, farm_id, type, occurred_at, author_id, animal_id (nullable), group_id (nullable), payload JSONB, client_op_id (unique), created_at — **append-only** |
| `breeding_cycles` | id, farm_id, group_id or animal_id, mating_start, mating_end, expected_from, expected_to, status (`open`/`born`/`failed`) |
| `reminders` | id, farm_id, due_at, kind, ref_id, status (`pending`/`sent`/`dismissed`), sent_at |
| `feed_items` | id, farm_id, name, unit (`bale`/`roll`/`kg`/`bag`) |
| `feed_movements` | id, feed_item_id, qty (signed), kind (`in`/`out`/`adjust`), date, price_total_kzt (nullable), event_id (nullable) |
| `feed_norms` | farm_id, feed_item_id, species, category (nullable), qty_per_head_per_day |
| `finance_entries` | id, farm_id, direction (`income`/`expense`), category, amount_kzt, date, note, event_id (nullable) |
| `price_settings` | farm_id, species, category, price_per_head_kzt — user-entered, for herd value |
| `count_jobs` | id, farm_id, group_id, mode (`gate`/`pan`/`photo`), status (`queued`/`processing`/`done`/`failed`), media_key, result_count, result_preview_key, corrected_count, error, created_by |
| `jobs` | id, kind, payload, status, attempts, run_after, locked_at |
| `vet_articles` | id, slug, lang, title, body_md, symptoms[], red_flags[], notifiable (bool), source, verified_by, embedding (vector) |
| `vet_drugs` | id, lang, name, active_substance, species[], usage_md (from official instructions), withdrawal_meat_days, withdrawal_milk_days, source |
| `audit_log` | id, farm_id, user_id, action, entity, entity_id, diff JSONB, at |

Event types: `birth`, `mating`, `mating_period`, `transfer`, `sale`, `purchase`, `death`, `loss`, `vaccination`, `treatment`, `weaning`, `shearing`, `weighing`, `count_adjust`, `count_result`.

## 5. API (prefix `/api/v1`, JSON, JWT bearer)

| Method | Path | In → Out |
|---|---|---|
| POST | `/auth/register` | name, phone, password → tokens |
| POST | `/auth/login` | phone, password → tokens |
| POST | `/auth/refresh` | refresh_token → new tokens (old refresh token replaced; repeating the call returns the same new refresh token until it is used) |
| POST | `/auth/logout` | refresh_token → 204 (refresh token revoked) |
| POST | `/auth/google` | id_token, lang → tokens (201 new user / 200 existing) |
| GET | `/me` | → user + memberships |
| POST | `/farms` | name, region, timezone → farm (caller = owner) |
| GET | `/farms/{id}` | → farm + caller's role (any member; non-members get 404) |
| PATCH | `/farms/{id}` | name, region, timezone → farm (owner/admin) |
| DELETE | `/farms/{id}` | confirm_name (must equal farm name) → 204 (owner; cascades all farm data) |
| GET | `/farms/{id}/members` | → members with roles |
| POST | `/farms/{id}/invites` | role → code, link, expires_at (owner: admin/member; admin: member only) |
| GET | `/invites/{code}` | → farm name, role (signed-in users; does not use up the code; rate limited) |
| POST | `/invites/{code}/accept` | → membership |
| PATCH | `/farms/{id}/members/{user_id}` | role → membership (owner only; `owner` = transfer ownership, old owner becomes admin) |
| DELETE | `/farms/{id}/members/{user_id}` | → 204 (owner: anyone; admin: members only; anyone: self = leave; owner can't leave) |
| POST | `/farms/{id}/onboarding` | [{species, mode, counts by category}] → groups |
| GET | `/species` | → species with gestation, weaning age, age categories (codes; the client translates) |
| GET/POST/PATCH | `/farms/{id}/groups` | CRUD |
| GET/POST/PATCH | `/farms/{id}/animals` | CRUD + filters (`status`, `species`, `category`, `pregnant`, `q`) |
| POST | `/farms/{id}/events` | event → event (+ side effects: counts, animals, reminders, finance) |
| GET | `/farms/{id}/events` | filters → paginated events |
| GET | `/farms/{id}/breeding/upcoming` | → open cycles with windows |
| GET | `/farms/{id}/dashboard` | → herd totals, feed days left, month P&L, herd value |
| GET/POST | `/farms/{id}/feed/items`, `/feed/movements`, `/feed/norms` | CRUD |
| GET/POST | `/farms/{id}/finance/entries` | CRUD |
| POST | `/farms/{id}/count-jobs` | multipart media, group_id, mode → job (queued) |
| GET | `/farms/{id}/count-jobs/{job_id}` | → status, result, preview |
| PATCH | `/farms/{id}/count-jobs/{job_id}` | corrected_count → job (+ `count_result` event) |
| POST | `/sync/push` | [{client_op_id, entity, op, data, client_ts}] → per-op ack/reject |
| GET | `/sync/pull?farm_id&cursor` | → changes since cursor, new cursor |
| GET | `/vet/articles?lang&q` | → articles |
| POST | `/vet/triage` | lang, species, symptoms text → {level: `urgent_vet`/`see_vet_soon`/`observe`, articles[], notifiable_warning} |
| GET | `/farms/{id}/audit` | → audit entries (owner/admin) |

## 6. Functional requirements

### Stage 1 — herd, roles, breeding, offline

- **FR-1 Farm account.** User creates a farm and becomes `owner`.
  *Accept:* farm created; membership role `owner`; user can be member of several farms and switch between them.
- **FR-2 Invites.** Owner/admin creates invite code/link with role; invitee accepts.
  *Accept:* code expires (default 7 days), single use; role applied; event in audit log (added with the Audit log task, FR-15).
- **FR-3 Roles.** `owner`: everything incl. delete farm, transfer ownership, grant/revoke admin. `admin`: everything except deleting farm, changing owner and granting/revoking admin (admin invites and removes members only). `member`: create events, counts, view; cannot delete animals/groups or manage members.
  *Accept:* API returns 403 for forbidden actions (tests for each role × action matrix); ownership transfer keeps exactly one owner.
- **FR-4 Onboarding wizard.** Enter species + counts per category in one form.
  *Accept:* creates aggregate groups with `group_counts`; whole flow ≤ 3 screens; done in < 5 min for 5 species.
- **FR-5 Groups & animals.** Aggregate groups (counts by category) and individual animals (optional tag number, name, color mark, photo, parents).
  *Accept:* animal without tag number is valid; moving animal between groups emits `transfer` event.
- **FR-6 Events.** Quick actions: birth, mating/mating period, transfer, sale, purchase, death, loss, vaccination, treatment, weaning, shearing, weighing, count adjust.
  *Accept:* events are append-only (no UPDATE/DELETE endpoints; corrections = new compensating event); `death`/`loss` require photo or explicit "no photo" flag; aggregate counts update correctly; each event shows author and time.
- **FR-7 Birth.** Birth event with mother (animal) or group + number/sex of offspring.
  *Accept:* offspring added to the chosen group (aggregate count or new animals with `mother_id`); related breeding cycle closed as `born`.
- **FR-8 Age categories.** Category derived from species + sex + age (from `species_config`).
  *Accept:* daily job recomputes; when animals in a group reach a threshold, a suggestion appears ("20 lambs are 4 months — move to weaning group?") — never auto-moved without confirmation.
- **FR-9 Breeding windows.** From `mating` (single date) or `mating_period` (start–end) compute expected birth window = [start + gestation_min, end + gestation_max].
  *Accept:* unit tests per species; window shown on group/animal card and in "upcoming" list.
- **FR-10 Reminders.** Create reminders: window start − 14 days ("prepare"), window start, window end + 1 day ("overdue"); plus user-defined (vaccination etc.).
  *Accept:* shown in the in-app notification center (badge + list) to all farm members, in their language; dismissed reminders not shown again; no duplicates after re-sync. Delivery is channel-agnostic: Web Push (PWA) and FCM (Android) are added as extra channels later.
- **FR-11 Search & filters.** Search by tag number/name; chip filters (pregnant, due soon, weaning due, older than N years, status).
  *Accept:* filters work offline on local data.
- **FR-12 Offline.** All Stage-1 create/read flows work without network.
  *Accept:* operations stored in Dexie outbox with `client_op_id`; on reconnect `/sync/push` is idempotent (re-sending same ops creates no duplicates); pull applies server changes; offline indicator + pending count visible.
- **FR-13 Conflict rules.** Events never conflict (append-only). Attribute edits on animals/groups: last-write-wins by server receive time, previous value saved in `audit_log`.
  *Accept:* test: two clients edit same animal offline → both edits visible in audit, last one current.
- **FR-14 i18n.** kk and ru; language per user; no hard-coded UI strings.
  *Accept:* CI check fails if a key is missing in either `kk.json` or `ru.json`.
- **FR-15 Audit log.** Owner/admin can view who did what and when.
  *Accept:* every mutating endpoint writes an audit entry.

### Stage 2 — finance & feed (manual)

- **FR-16 Finance entries.** Manual income/expense with categories (feed, vet, labour, transport, sale of livestock, wool, milk, other).
  *Accept:* `sale` and feed `purchase` events with price create linked finance entries automatically (editable, linked by `event_id`).
- **FR-17 Feed stock.** Feed items, movements (in/out/adjust), norms per head per day.
  *Accept:* "days left" = stock / (Σ heads × norm); warning when < 14 days; no external price fetching.
- **FR-18 Dashboard.** Herd totals by species/category, feed gauges (days left), month/season P&L chart, herd value from user-entered prices.
  *Accept:* loads from local data offline; values match unit-tested calculations.

### Stage 3 — counting (CV)

- **FR-19 Count job.** Upload video/photo + group + mode → processed by worker.
  *Accept:* API returns immediately with `queued`; offline capture stored locally and uploaded on reconnect; original media deleted after processing (keep preview frame + result JSON).
- **FR-20 Gate mode.** Static camera, count line, ByteTrack IDs, count only forward crossings.
  *Accept:* animal crossing back and forth is counted once; error measured on ≥ 10 own test videos and reported in README.
- **FR-21 Pan mode.** Single-direction sweep; camera motion via optical flow/homography; detections mapped to panorama coordinates; dedupe by position.
  *Accept:* warning if sweep direction reverses; result shown with numbered boxes.
- **FR-22 Photo mode.** 1–3 photos; detector (density model optional later).
  *Accept:* numbered markers; tap to remove false positive.
- **FR-23 Review & correct.** User sees annotated preview and can correct ±.
  *Accept:* corrected count saved; comparison with herd records shows difference; optional `count_adjust` event only after explicit confirmation.
- **FR-24 Detector.** `Detector` protocol: `detect(frame) -> list[Detection(cls, conf, bbox)]`. Classes: sheep, goat, cattle, horse, camel.
  *Accept:* swap implementation via config; fine-tuned weights evaluated (mAP + per-class report) in `ml/notebooks`.

### Stage 4 — vet reference & triage

- **FR-25 Reference.** Verified articles and drug entries (kk/ru) with source, red flags, withdrawal periods.
  *Accept:* every drug shows meat/milk withdrawal period; Kazakh texts marked human-verified.
- **FR-26 Triage.** Symptoms → level (`urgent_vet` / `see_vet_soon` / `observe`) + relevant articles via RAG.
  *Accept:* LLM output never contains dosages (doses only rendered from `vet_drugs` records); any red-flag match forces `urgent_vet`; notifiable diseases (e.g. FMD, brucellosis, anthrax) trigger "report to veterinary service" notice; disclaimer "not a substitute for a veterinarian" on every answer.

## 7. Non-functional requirements

- **Offline-first:** app shell + data cached; usable on 3G/no network.
- **Mobile UX:** touch targets ≥ 48 px, primary actions as big buttons, no wide tables on mobile (cards/tiles instead).
- **Performance:** main screen interactive < 2 s on mid-range Android from cache.
- **Security:** JWT (short access + refresh), bcrypt/argon2 passwords, Google ID token verification (signature, `aud`, `iss`, `exp`), farm-scoped authorization on every query, rate limiting on auth.
- **Privacy:** minimal personal data; media deleted after processing; no user personal data sent to free-tier LLM APIs (only symptom text).
- **Portability:** everything runs via `docker compose up`; no vendor lock-in.
- **Units/locale:** KZT integers, dates in farm timezone, kk/ru.

## 8. Out of scope (do NOT build now)

- Native Android app (later stage)
- Scraping or fetching market prices from any website
- Integration with ISZh / TortTulik
- Payments/subscriptions
- English UI
- Notebook-photo import, weight estimation, vet marketplace, pedigree inbreeding warnings
- LLM-generated treatment plans or dosages
- SMS delivery
- Telegram bot and Telegram login (postponed; revisit after the family test)

## 9. Tasks (implement in order)

### Stage 0 — skeleton
- [x] Monorepo layout from §3, `docker-compose.yml` (api, worker, db, web), `.env.example`
- [x] FastAPI app factory, settings, DB session, Alembic init, `/health`
- [x] React + Vite + TS + Tailwind + shadcn/ui + i18next skeleton with kk/ru switch
- [x] CI: ruff, mypy, pytest, ESLint, Vitest, i18n key check

### Stage 1
- [x] Users + auth (phone/password, JWT, refresh) — tests
- [x] Google sign-in (`/auth/google`)
- [x] Auth UI: login/register screens (phone/password + Google), token storage and refresh in the client
- [x] Farms, memberships, invites, role matrix — tests for every role × action (FR-1..3)
- [x] Farm UI: create farm, switch between farms, members and roles, invite link + accept page `/invite/{code}` (FR-1..3)
- [x] `species_config` reference data + deriving the age category from species, sex and age (FR-8)
- [ ] Groups, group_counts, animals (FR-5)
- [ ] Events endpoint with side effects, append-only (FR-6, FR-7)
- [ ] Age-category suggestions: daily job, move only after confirmation (FR-8)
- [ ] Onboarding wizard API + UI (FR-4)
- [ ] Herd home screen: group tiles, animal cards, quick-action buttons
- [ ] Breeding cycles + windows (FR-9) — unit tests per species
- [ ] Reminders + worker scheduler + in-app notification center (FR-10)
- [ ] Search & chip filters (FR-11)
- [ ] Dexie schema, outbox, sync engine, `/sync/push` + `/sync/pull` (FR-12, FR-13) — idempotency tests
- [ ] Audit log (FR-15)
- [ ] PWA manifest + service worker; install prompt; Web Push for reminders

### Stage 2
- [ ] Finance entries + auto-link from events (FR-16)
- [ ] Feed items, movements, norms, days-left calc (FR-17)
- [ ] Dashboard with gauges and charts (FR-18)

### Stage 3
- [ ] `jobs` queue + worker loop
- [ ] Count job API + media upload + deletion policy (FR-19)
- [ ] `Detector` protocol + pretrained baseline (FR-24)
- [ ] Gate mode with forward-only line counting (FR-20)
- [ ] Pan mode (FR-21), photo mode (FR-22)
- [ ] Review/correct UI (FR-23)
- [ ] `ml/`: labeling guide, training notebook (Kaggle/Colab), evaluation report, fine-tuned weights for 5 classes

### Stage 4
- [ ] Vet reference schema + admin import from verified sources (FR-25)
- [ ] pgvector embeddings + retrieval
- [ ] Triage endpoint with red-flag rules and no-dose guard (FR-26) — tests that output contains no dosage patterns

## 10. Conventions & commands

- Python: ruff format + ruff check, mypy strict on `app/`, pytest; layered modules (`router.py`, `schemas.py`, `models.py`, `service.py`) per feature.
- Frontend: feature folders, TanStack Query for server state, Dexie for offline state; components small; all strings via `t()`.
- Commits: Conventional Commits (`feat:`, `fix:`, `chore:`).
- Run: `docker compose up --build`
- Migrate: `docker compose exec api alembic upgrade head`
- Backend tests: `docker compose exec api pytest`
- Frontend dev: `cd web && npm run dev`; tests: `npm test`

Environment variables (`.env.example`, no real values):
```
POSTGRES_USER=malesep
POSTGRES_PASSWORD=malesep
POSTGRES_DB=malesep
DATABASE_URL=postgresql+asyncpg://malesep:malesep@db:5432/malesep
JWT_SECRET=change-me
JWT_ACCESS_TTL_MIN=30
JWT_REFRESH_TTL_DAYS=30
GOOGLE_CLIENT_ID=
TELEGRAM_BOT_TOKEN=      # later
TELEGRAM_BOT_USERNAME=   # later
LLM_PROVIDER=groq
LLM_API_KEY=
MEDIA_DIR=/data/media
DETECTOR_WEIGHTS=/data/weights/detector.pt
CORS_ORIGINS=http://localhost:5173
PUBLIC_WEB_URL=http://localhost:5173
DEFAULT_TIMEZONE=Asia/Almaty
```

## 11. Open questions

- Final product name (MalEsep is a working title).
- Source and reviewer for the vet reference; reviewer for Kazakh translations.
- Verified gestation ranges per species (current seed values are approximate: sheep ≈145–150, goat ≈145–155, cattle ≈280–285, horse ≈330–345, camel ≈370–400 days).
- Free-tier limits and pricing thresholds (decide after family test).
