# Chapter reader frontend

React and Vite frontend for the Library Management System. The first phase covers reader login, a personal overview, current loans and overdue reminders, current loans with optional searchable history, and a read-only reader profile. The visual brand “Chapter” can be renamed independently of the database.

## Run locally

Open a terminal in `client`:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. Select **Explore demo account** to review the complete reader flow without the backend. `npm run build` creates the production build in `dist`.

Demo records are fictional and separate from the SQL seed data. Their dates are relative to today to demonstrate upcoming and overdue loans. No demo action changes the database. Refreshing the page returns to sign-in; neither credentials nor account records are persisted in browser storage.

## Python API integration

The existing Python backend is empty, so real authentication is not implemented by this frontend. Copy `.env.example` to `.env.local`, set `VITE_API_BASE_URL` to your Python API origin/prefix, and restart Vite when these endpoints are ready:

- `POST /auth/login`: accepts `{ "email": "...", "password": "..." }`; validates a hashed password and creates a secure HTTP-only session cookie. Return 200 or 204 on success and 401 for rejected credentials.
- `GET /readers/me`: returns the signed-in reader as `{ "reader_id": 1, "name": "...", "email": "...", "phone_no": "...", "address": "..." }`.
- `GET /readers/me/loans`: returns an array of that reader's loans, joining `reserve`, `books`, and `authors`. Each record has `reserve_id`, `ISBN`, `title`, `author`, `genre`, `reserve_date`, `due_date`, and `return_date`. Dates use `YYYY-MM-DD`; `return_date` is null for active loans. Include both active and returned records.
- `POST /auth/logout`: invalidates the session cookie and returns 200 or 204.

These are proposed endpoint contracts, not endpoints that already exist. `src/api.js` is the single integration point. No request is sent on sign-in until an API URL is configured. Requests include credentials for cookie sessions. The backend must allow the exact frontend origin with credentials if served on a different origin, enforce reader ownership on every request, protect session mutations against CSRF, and set appropriate cookie flags for the deployment. Use HTTPS in production. No secret belongs in a `VITE_` environment variable.

## Proposal alignment and scope

This phase follows the requested priority of login and the reader page. The proposal describes member self-service as a stretch goal; librarian management, inventory editing, checkouts, and returns remain future workflows. Readers can inspect their loans and profile but cannot modify library records. Active loans have a null return date; overdue loans have a due date earlier than today. Loans shows current checkouts by default; Show history includes returned books. The 14-day policy is displayed; the backend must set and enforce checkout dates and due dates. No fine amounts or online payments are invented because the fine policy is not defined.

The existing SQL schema links `readers.login_id` to `authentication.login_id`; authenticate through that relationship rather than assuming the proposal's earlier ERD structure. The database and Python files are unchanged.

## Manual verification

1. Open the login page; check required email/password validation and the password visibility control.
2. With no API URL, submit a valid-looking email and password. A clear message explains that live authentication is not connected.
3. Open the demo; confirm three active loans, one overdue, and one returned record.
4. Open Loans and confirm only current checkouts appear, ordered by due date. Enable Show history to include returned books and their return dates, then disable it to return to current loans. Search by title/author/ISBN in both views and check the no-results state.
5. Open My profile, then sign out. Refresh to confirm the app returns to sign-in.
6. Check narrow and wide screens and keyboard navigation.

## Book search and reservations

Select **Search books** in the reader sidebar. Search all fields or choose title, author, or ISBN; filter by availability. Each result shows available and total physical copies. Select the cover or title for the summary, publisher, publication year, genre, ISBN, and copy counts. Titles with zero available copies can be reserved; duplicate waiting requests are prevented and shown under Your reservations. Available books are checked out through a librarian.

In demo mode, the catalog is fictional and reservations last for the current signed-in demo session, including navigation between pages. Signing out or refreshing clears them. No demo reservation changes MySQL.

For live mode, implement these additional endpoints in the Python backend:

- `GET /books`: returns an array of `{ ISBN, title, author, genre, summary, publisher, publication_year, total_copies, available_copies }`. ISBN is a string; both counts are nonnegative integers. Summary is a string (empty if unknown). Count available copies by excluding `REPAIR` copies and copies with an active loan (`return_date IS NULL`); count each physical copy only once. `src/catalog.js` includes the equivalent calculation for reference and tests.
- `GET /readers/me/holds`: returns the authenticated reader's hold records as `{ hold_id, ISBN, status }`, where active requests have status `WAITING`.
- `POST /readers/me/holds`: accepts `{ ISBN }` and returns the new `{ hold_id, ISBN, status: "WAITING" }`. Infer the reader from the authenticated session. Atomically recheck availability and duplicate waiting holds on the server; never trust the frontend's copy counts or accept an arbitrary reader ID.

These contracts are prepared in `src/api.js`; the Python endpoints do not exist yet. Failed requests are displayed rather than reported as successful reservations. Requests have a 15-second timeout and the catalog can be reloaded.

**Schema note:** the current `reserve` table represents actual copy loans and requires a non-null `copy_id`. A waiting reservation for an unavailable title needs its own holds table (or a deliberately revised schema). Do not insert waiting requests as active copy loans: that would conflict with the unique active-copy rule. No SQL changes are made by this frontend update.

Run search and reservation rule tests with `node --test catalog.test.js`. Manually check search by title, author, and ISBN; the no-results state; availability filters; unavailable-book reservation and duplicate prevention; book details with keyboard close/focus trapping; and reservation state after navigating to another page and back.
