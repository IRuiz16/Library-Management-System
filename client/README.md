# Chapter reader and librarian frontend

React/Vite reader portal with login, database-backed account creation, current loans, borrowing history, profile details, and logout. The catalog interface from the recent changes is preserved.

Librarians sign in through the same form using their numeric login ID. Their
dashboard includes catalog, loan, and member searches. Reader email login,
registration, and both demo dashboards are supported. Refresh restores either
role through its session cookie; all API requests use the shared `/api` prefix.

See [Reader authentication walkthrough](../docs/authentication.md) for the complete setup, endpoint contracts, file-by-file explanations, and testing commands.

## Run locally

Configure `server/.env` using `server/.env.example`, then start the Python API from the project root:

```sh
uv sync --project server --group dev
uv run --project server uvicorn src.main:app --app-dir server --reload
```

In another terminal, from `client`:

```sh
npm install
npm run dev
```

Vite proxies `/api` to Python on port 8000. Leave `VITE_API_BASE_URL` unset for this setup. Registration automatically signs in the new reader, and refresh restores an existing cookie session. Logout revokes that session and returns to the login screen. Passwords and tokens are not stored in browser local storage.

**Explore demo account** still works with fictional data without signing in; demo data does not touch MySQL. Demo state resets on refresh.

For browser regression checks, start Vite and run `node browser-smoke.mjs` from
`client`. This uses headless Chrome with isolated API fixtures and makes no MySQL
writes. Set `CHROME_PATH` if Chrome is installed somewhere other than the default
Windows path. It checks both login flows, reader registration, refresh, search,
book details, logout, and both demo dashboards. Backend tests separately exercise
the real service SQL against an isolated SQLite adapter.

The API implements `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/readers/me`, and `GET /api/readers/me/loans`. Private data is selected by the session's reader ID, and duplicate email registration rolls back the account transaction. The existing seed reader credentials remain compatible.

`npm run build` creates `dist`. The backend enforces reader ownership; checkouts, returns, and librarian record editing remain separate workflows.

## Book search and reservations

Librarians can manage titles from **Catalog** using **Add book**, **Edit**, and
**Delete**, and manage physical inventory through **Manage copies**. Authors and
publishers are selected from existing records. A newly added title automatically
includes one available copy in good condition. Its shelf location defaults to
**New arrivals** and can be changed in the add-book form. Use **Manage copies → Add
copy** for additional copies. Good
and fair copies are available unless checked out; copies in repair are unavailable.
Deletion requires confirmation, and the server preserves loan history. Successful
changes refresh the catalog and dashboard totals. The demo catalog remains read-only.

Select **Search books** in the reader sidebar. Search all fields or choose title, author, or ISBN; filter by availability. Each result shows available and total physical copies. Select the cover or title for the summary, publisher, publication year, genre, ISBN, and copy counts. Titles with zero available copies can be reserved; duplicate waiting requests are prevented and shown under Your reservations. Available books are checked out through a librarian.

In demo mode, the catalog is fictional and reservations last for the current signed-in demo session, including navigation between pages. Signing out or refreshing clears them. No demo reservation changes MySQL.

Live mode uses these endpoints under the /api prefix in the Python backend. The catalog endpoint is implemented; the holds endpoints still need implementation:

- `GET /books`: returns an array of `{ ISBN, title, author, genre, summary, publisher, publication_year, total_copies, available_copies }`. ISBN is a string; both counts are nonnegative integers. Summary is a string (empty if unknown). Count available copies by excluding `REPAIR` copies and copies with an active loan (`return_date IS NULL`); count each physical copy only once. `src/catalog.js` includes the equivalent calculation for reference and tests.
- `GET /readers/me/holds`: returns the authenticated reader's hold records as `{ hold_id, ISBN, status }`, where active requests have status `WAITING`.
- `POST /readers/me/holds`: accepts `{ ISBN }` and returns the new `{ hold_id, ISBN, status: "WAITING" }`. Infer the reader from the authenticated session. Atomically recheck availability and duplicate waiting holds on the server; never trust the frontend's copy counts or accept an arbitrary reader ID.

These contracts are prepared in `src/api.js`. Catalog loading is independent of reservation loading, so a missing or failed holds endpoint does not hide books. Reservation actions stay disabled until holds load successfully. Failed requests are displayed rather than reported as successful reservations. Requests have a 15-second timeout and the catalog can be reloaded.

**Schema note:** the current `reserve` table represents actual copy loans and requires a non-null `copy_id`. A waiting reservation for an unavailable title needs its own holds table (or a deliberately revised schema). Do not insert waiting requests as active copy loans: that would conflict with the unique active-copy rule. No SQL changes are made by this frontend update.

Run search and reservation rule tests with `node --test catalog.test.js`. Manually check search by title, author, and ISBN; the no-results state; availability filters; unavailable-book reservation and duplicate prevention; book details with keyboard close/focus trapping; and reservation state after navigating to another page and back.
