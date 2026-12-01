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

Run isolated backend tests from the repository root:

```powershell
uv run --project server python -m unittest discover -s server/tests -v
```
