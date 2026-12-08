# Library backend

From the repository root, install dependencies and start FastAPI:

```powershell
uv sync --project server
uv run --project server uvicorn src.main:app --app-dir server --reload
```

Configure MySQL with `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and
`DB_NAME` in `server/.env`. Load the library schema before the first startup.
Startup checks the reader session table and creates it if needed.

The API runs at `http://localhost:8000`; interactive documentation is at `/docs`.

- `GET /api/health` checks the database connection.
- `GET /api/books` returns the catalog with author, publisher, and copy counts.
- `GET /api/books?search=lantern` searches partial titles/authors or an exact ISBN.
- `GET /api/books/search/lantern` exposes the same search using the existing path.
- Authentication, registration, reader profiles, and loans retain their existing routes.
- Librarian login, logout, dashboard, searches, reports, inspection, and staff
  endpoints are available under `/api/librarian`.

Reader authentication uses the `chapter_session` cookie. Librarian authentication
uses a separate signed `librarian_session` cookie. Configure `SESSION_SECRET` in
`server/.env` with a stable random value to preserve librarian sessions across
server restarts. Without it, a temporary secret is generated at startup.

`src/main.py` owns application startup, middleware, and shared error handlers.
`routes/api.py` registers feature APIRouters under `/api`. Add future librarian
and management routers there, with authorization dependencies on protected routes.
Keep SQL in `queries`, database operations in `services`, and HTTP endpoints in
`routes`. The unfinished `member_route.py` is not registered; current reader
profile and loan endpoints are supplied by `auth_route.py`.

Librarians can create, update, and delete unreferenced titles through
`POST /api/librarian/books`, `PATCH /api/librarian/books/{isbn}`, and
`DELETE /api/librarian/books/{isbn}`. Shared book details are available through
`GET /api/books/{isbn}`. The protected `/api/librarian/books/options` endpoint
lists existing authors and publishers for the librarian forms.

Physical inventory uses `GET`/`POST /api/librarian/books/{isbn}/copies` and
`PATCH`/`DELETE /api/librarian/books/{isbn}/copies/{copy_id}`. Copy routes,
controllers, services, and SQL are kept in the corresponding `book_copy` files.
Creating a title also creates one `GOOD` physical copy in the same transaction,
so the book is immediately available. The optional `shelf_location` creation field
defaults to `New arrivals`. Additional copies can be added separately. `REPAIR` copies and copies
with active loans are excluded from availability. Copies with borrowing history
cannot be deleted; titles referenced by copies, loans, reports, or holds are retained.

Readers can place holds on unavailable titles through:

- `GET /api/readers/me/holds`: list the reader's waiting holds and queue positions.
- `GET /api/readers/me/holds?include_history=true`: include cancelled and fulfilled holds for the reader's Books history, with author names. Closed holds have no queue position.
- `POST /api/readers/me/holds`: accept `{ "ISBN": "9780141439518" }` and return a new waiting hold.
- `DELETE /api/readers/me/holds/{hold_id}`: cancel an owned hold, preserving its history.

All three require a reader session. Available books and duplicate active holds
return 409. Placement locks the title while checking stock and duplicates, and a
unique active-hold constraint provides an additional safeguard. Queue order uses
hold IDs; cancelled holds are excluded from positions. Holds do not create loans
or change copy availability. Returned copies are not automatically allocated or
checked out; librarian fulfillment remains a separate workflow.

The additive `database/book_holds.sql` migration is checked and applied at startup
only when `book_holds` is missing. The main database setup script includes the same
table for new installations. Restart the API after updating to initialize it.
Catalog loading remains independent of hold loading.

Librarians can view waiting holds at `GET /api/librarian/holds/active`,
list available copies at `GET /api/librarian/copies/available?ISBN=...`,
check out a copy with `POST /api/librarian/loans/checkout`
(`reader_id`, `copy_id`), and return it with
`POST /api/librarian/loans/{reserve_id}/return`. Checkout creates a 14-day loan
and marks only that reader's waiting hold for the same title as `FULFILLED`
in the same transaction. Adding or returning a copy leaves holds waiting.
Holds remain in history, and fulfillment removes them from active lists.

For an existing database, run `database/fulfill_book_holds.sql` in MySQL
Workbench before using checkout. Startup only creates missing tables; it does
not update an existing status enum. Both setup scripts include `FULFILLED`
for new databases. Copy allocation remains a librarian decision; checkout
does not enforce hold queue priority.

Overdue returns assess **$0.25 per day** after the due date. Fines are derived
from committed `reserve.due_date` and `reserve.return_date` values in integer
cents, including existing returned loan history. Unreturned loans have no
assessed fine yet; returns on or before the due date have no fine. The return response includes
`fine_cents` for that loan and `fine_balance_cents` for its reader.
`GET /api/readers/me` also includes `fine_balance_cents`, `hold_blocked`,
`daily_fine_cents`, and `hold_limit_cents`. Balances of 500 cents or more
block new hold requests with 403; balances below 500 cents are allowed. Existing holds
and cancellation remain available. Reader locks serialize hold eligibility
checks with fine assessment during return.

Online fee payment is simulated. `POST /api/readers/me/fines/demo-payment`
accepts only `amount_cents` (a positive integer matching the outstanding balance)
and `payment_id` (a UUID used to safely retry). A reader lock serializes payments
with returns and hold eligibility checks. The credit is committed atomically;
reusing the same reference cannot apply it twice. New fines after payment still
count toward the balance. The response includes the credited amount, remaining
balance, and updated hold eligibility. No payment gateway is used or real money charged.

Restart the API to create `demo_fine_payments` automatically if it is missing,
or run `database/demo_fine_payments.sql` in Workbench. The main setup script also
includes it. This table stores only reader IDs, payment references, amounts, and
timestamps; fictional card and billing fields are read-only and never sent to
the server. Extra payment input fields are rejected.

Run isolated backend tests from the repository root:

```powershell
uv run --project server python -m unittest discover -s server/tests -v
```

Librarians can open **Staff Management** to create another librarian with a name,
email, and password (8-128 characters). The generated login ID is shown after
creation and in the staff list. Staff can sign in with their email or login ID
and password; reader email sign-in continues to work. The login endpoint accepts
`identifier` (email or ID) and the existing `login_id` request field.
`POST /api/librarian/staff` requires a librarian session and creates both account
records in one transaction. Demo mode does not create staff.

For an existing database, run `database/staff_email.sql` once in MySQL Workbench
before using staff management. It preserves existing staff and login IDs and
reuses the staff-management seed emails for matching demo staff. Other existing
staff receive unique placeholder emails that you can replace. Fresh databases
use the updated main setup script. Do not rebuild an existing database to apply this change.
