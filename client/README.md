# Chapter reader and librarian frontend

React/Vite reader portal with login, database-backed account creation, current loans, borrowing history, profile details, and logout. The catalog interface from the recent changes is preserved.

Librarians sign in through the same form using their numeric login ID. Their
dashboard includes catalog, loan, and member searches. Reader email login,
registration, and both demo dashboards are supported. Refresh restores either
role through its session cookie; all API requests use the shared `/api` prefix.

See [Reader authentication walkthrough](../docs/authentication.md) for the complete setup, endpoint contracts, file-by-file explanations, and testing commands.

## Frontend structure

```text
src/
  App.jsx                 Session-based choice of login, reader, or librarian screen
  api/                    Shared request client and API calls grouped by feature
  components/             Shared branding, header, logout, book cover, and loan status
  data/                   Fictional demo accounts and catalog
  features/
    auth/                 Login/registration form and session restoration hook
    catalog/              Reader search, book details, holds, and catalog hook
    reader/               Reader dashboard, overview, loans, and profile
    librarian/            Librarian dashboard, overview, loans, and members
      catalog/            Title forms, copy management, and inventory dialogs
  styles/                 Formatted styles grouped by purpose; index.css defines order
  utils/                  Date helpers, catalog rules, and PDF export
tests/                    Catalog rule tests and browser regression checks
```

Keep shared UI in `components/`, feature-specific UI in its feature folder, and
network calls in `api/`. `App.jsx` selects the screen; `features/auth/useSession.js`
handles restoring sessions and expiration. `features/catalog/useCatalog.js` owns
reader catalog loading and hold mutations. Styles are imported in their existing
cascade order through `src/styles/index.css`.

Run `npm run format` to format the frontend and `npm run format:check` to check
formatting. Run `npm run lint`, `npm test`, and `npm run build` for validation.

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

For browser regression checks, start Vite and run `npm run test:browser` from
`client`. This uses headless Chrome with isolated API fixtures and makes no MySQL
writes. Set `CHROME_PATH` if Chrome is installed somewhere other than the default
Windows path. It checks both login flows, reader registration, refresh, search,
book details, logout, and both demo dashboards. Backend tests separately exercise
the real service SQL against an isolated SQLite adapter.

The API implements `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/readers/me`, and `GET /api/readers/me/loans`. Private data is selected by the session's reader ID, and duplicate email registration rolls back the account transaction. The existing seed reader credentials remain compatible.

`npm run build` creates `dist`. The backend enforces reader ownership; checkouts, returns, and librarian record editing remain separate workflows.

## Book search and holds

Librarians can manage titles from **Catalog** using **Add book**, **Edit**, and
**Delete**, and manage physical inventory through **Manage copies**. Authors and
publishers are selected from existing records. A newly added title automatically
includes one available copy in good condition. Its shelf location defaults to
**New arrivals** and can be changed in the add-book form. Use **Manage copies → Add
copy** for additional copies. Good
and fair copies are available unless checked out; copies in repair are unavailable.
Deletion requires confirmation, and the server preserves loan history. Successful
changes refresh the catalog and dashboard totals. The demo catalog remains read-only.

Select **Search books** in the reader sidebar. Search all fields or choose title, author, or ISBN; filter by availability. Each result shows available and total physical copies. Select the cover or title for the summary, publisher, publication year, genre, ISBN, and copy counts. Titles with zero available copies offer **Place hold**. Duplicate waiting holds are prevented. Available books are checked out through a librarian.

The reader's **Books** page combines loans and holds, with **All books**, **Current loans**, **Books on hold**, **History**, and **Overdue books** filters. Search by title, author, or ISBN within each filter. Current loans include overdue books; books due today are not overdue. History includes returned loans and cancelled or fulfilled holds. Separate rows preserve each checkout and hold event, including repeated activity for the same title. Waiting holds show queue positions and a **Cancel hold** action. Holds share state with catalog actions, and entering Books refreshes loans and hold history without loading the catalog. Demo holds follow the same flow locally.

**My profile** shows the fine balance beside the reader's name. Overdue returns
cost $0.25 per day; balances of $5.00 or more block new holds. The server enforces
eligibility, and the catalog explains disabled hold actions. Account data is
refreshed when moving between reader pages. **Pay fees online (demo)** shows
prefilled, read-only fictional card and billing fields. Submitting **Pay [amount]
(demo)** applies exactly the displayed balance as a simulated payment, updates
the profile, and restores hold eligibility when the balance falls below $5.00.
Only the amount and a retry reference are submitted; card and billing details
are never sent or saved. No real money is charged. The demo account starts with
$1.50 in fictional fines and handles its payment locally. Signed-in accounts
persist simulated credits across refreshes through the API.

In demo mode, holds use fictional data and last for the current demo session, including navigation between pages. Signing out or refreshing clears them. Live holds persist in MySQL across logout and refresh.

Live mode implements these endpoints under the `/api` prefix:

- `GET /books`: returns an array of `{ ISBN, title, author, genre, summary, publisher, publication_year, total_copies, available_copies }`. ISBN is a string; both counts are nonnegative integers. Summary is a string (empty if unknown). Count available copies by excluding `REPAIR` copies and copies with an active loan (`return_date IS NULL`); count each physical copy only once. `src/utils/catalog.js` includes the equivalent calculation for reference and tests.
- `GET /readers/me/holds`: returns the authenticated reader's hold records as `{ hold_id, ISBN, title, status, created_at, queue_position }`, where active requests have status `WAITING`.
- `POST /readers/me/holds`: accepts `{ ISBN }` and returns the new `{ hold_id, ISBN, title, status: "WAITING", created_at, queue_position }`. The reader comes from the authenticated session. The server rechecks availability and duplicate holds under a title lock; a unique database constraint also prevents duplicates.

- `DELETE /readers/me/holds/{hold_id}`: cancels only a hold owned by the signed-in reader. Cancelled holds are retained as history.

These contracts are implemented in `src/api/`. Catalog loading is independent of hold loading, so a missing or failed holds endpoint does not hide books. Hold actions stay disabled until holds load successfully. Failed requests are displayed rather than reported as successful holds. Requests have a 15-second timeout and the catalog can be reloaded.

**Schema note:** `book_holds` stores the waiting queue separately from `reserve`, which represents actual copy loans. The additive `database/book_holds.sql` migration runs automatically at API startup when the table is missing. Holds are ordered by placement; cancellation moves later readers forward. A waiting hold does not allocate a copy, create a loan, or automatically check out a returned book. Librarian checkout/fulfillment remains a separate workflow.

Run search and reservation rule tests with `npm test`. Manually check search by title, author, and ISBN; the no-results state; availability filters; unavailable-book reservation and duplicate prevention; book details with keyboard close/focus trapping; and reservation state after navigating to another page and back.
