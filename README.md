# QuickOps Ops Queue

## 1. Project Overview

QuickOps Ops Queue is a full-stack operations queue application for tracking incoming requests and assigning them to agents using deterministic skill and capacity rules.

## 2. Tech Stack

- Next.js (App Router)
- TypeScript
- Tailwind CSS v4
- MySQL 8
- `mysql2/promise` (direct parameterized SQL, no ORM)
- Vitest

## 3. Key Features

- Responsive dashboard with sidebar navigation (`Dashboard` and `Create Request`) and mobile/tablet slide-out menu.
- Queue overview counts (`Total`, `Assigned`, `Unassigned`) and agent workload cards with capacity progress bars.
- Combined priority and assignment filters.
- Responsive requests display (cards on mobile, compact table on tablet, full table on desktop).
- Client-side pagination (`5` per page on mobile, `10` per page on tablet/desktop).
- Server-side request validation and creation (`POST /api/requests`).
- Deterministic, transaction-safe assignment endpoint (`POST /api/assignments`).
- One-time idempotent database initialization and seeding with UTC timestamps.

## 4. Prerequisites

- Node.js (v20+ recommended) and npm
- MySQL 8 server running locally

## 5. Installation and Setup

```bash
npm install
cp .env.example .env.local
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Then update `.env.local` with your local MySQL credentials.

## 6. Environment Variables

Defined in `.env.example` (`.env.local` is ignored by Git):

- `DB_HOST` — MySQL host (default: `localhost`)
- `DB_PORT` — MySQL port (default: `3306`)
- `DB_USER` — MySQL username (default: `root`)
- `DB_PASSWORD` — MySQL password
- `DB_NAME` — database name (default: `quickops`)

## 7. Database Setup

1. Create the database in MySQL 8 (if it does not exist yet):

   ```sql
   CREATE DATABASE IF NOT EXISTS quickops;
   ```

2. Tables (`agents`, `requests`, `app_meta`) and initial seed data are created automatically on the first request to `/api/agents`, `/api/requests`, or `/api/assignments` via `initializeDatabase()` in `src/lib/init-db.ts`.
3. Seeding runs only once (tracked by `app_meta.initial_seed_completed`), so restarts and manual deletes or truncates are never overwritten.
4. All `DATETIME` values are stored and read in UTC.

## 8. Running the Application

Development server:

```bash
npm run dev
```

Production build and start:

```bash
npm run build
npm start
```

Open `http://localhost:3000`. To verify database connectivity directly, visit `http://localhost:3000/api/db-check`.

## 9. API Endpoints

- `GET /api/db-check` — checks MySQL connectivity and returns `{ connected, databaseName }`.
- `GET /api/agents` — returns all agents (`id`, `name`, `skills`, `capacity`).
- `GET /api/requests` — returns all requests ordered by priority, `createdAt` (UTC ISO string), and `id`.
- `POST /api/requests` — validates and creates a new unassigned request (`title`, `priority` 1–3, `skill`: `api` | `ui` | `data` | `security`, `effortPoints` 1–5). Generates `id` and UTC `createdAt` on the server.
- `POST /api/assignments` — runs the assignment algorithm in a transaction with `FOR UPDATE` locks and returns `{ success, assignedCount, unassignedCount, unassignedRequests }`.

## 10. Assignment Logic

Implemented in `src/lib/assignment.ts`:

- Processes only unassigned requests, leaving existing assignments unchanged.
- Calculates each agent's remaining capacity by subtracting effort points of all currently assigned requests.
- Sorts unassigned requests by `priority` ascending, `createdAt` ascending, then `id` ascending.
- Matches agents with the required `skill`:
  - None match → `no_matching_skill`.
  - Match exists, insufficient remaining capacity → `no_capacity`.
- Selects the eligible agent with the highest remaining capacity after assignment; breaks ties by lowest lexical `id`.
- Deducts assigned effort immediately during the run. Repeated runs are idempotent.

## 11. Running Tests

```bash
npm test
npm run test:watch
npx tsc --noEmit
npm run build
```

## 12. Project Screenshots

`In Sequence of action`

<img width="1917" height="910" alt="Screenshot 2026-12-29 142247" src="https://github.com/user-attachments/assets/763f584d-50c9-4acf-88fe-853ba1ba4877" />
<img width="1917" height="911" alt="Screenshot 2026-12-29 142328" src="https://github.com/user-attachments/assets/e68605f0-5b62-4521-a8ff-ecaf084500c2" />
<img width="1917" height="908" alt="Screenshot 2026-12-29 142340" src="https://github.com/user-attachments/assets/4f69b3e1-176f-4543-a5c9-2e84e3d5d696" />
<img width="1917" height="883" alt="Screenshot 2026-12-29 142354" src="https://github.com/user-attachments/assets/2440924c-4328-45ae-a629-121a1b1f1156" />
<img width="1917" height="912" alt="Screenshot 2026-12-29 142411" src="https://github.com/user-attachments/assets/445d6926-e8e3-4ba7-8c19-6947366bd954" />
<img width="1417" height="367" alt="Screenshot 2026-12-29 142510" src="https://github.com/user-attachments/assets/ffe69283-9b30-4ae6-9a90-bc187a1c03f1" />






