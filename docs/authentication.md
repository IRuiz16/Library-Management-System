# Reader login, registration, and logout

This change connects the existing React reader portal to a FastAPI/MySQL backend. It preserves the catalog UI and loan/history screens from the pulled changes.

## Start the application

From the **Library-Management-System project root**:

1. Copy `server/.env.example` to `server/.env` and enter your existing MySQL username, password, and database name. This file is ignored by Git. Do not put the password in React environment variables.
2. Keep your existing database. **Do not rerun `database/library_management_setup.sql` just to enable login: that script drops and recreates the database.** The API only creates the new `reader_sessions` table if missing. If your database account cannot create tables, run `database/auth_sessions.sql` once in MySQL Workbench with the correct database selected.
3. Start Python in one terminal:

```powershell
uv sync --project server --group dev
uv run --project server uvicorn src.main:app --app-dir server --reload
```

4. Start React in a second terminal:

```powershell
cd client
npm install
npm run dev
```

5. Open the URL Vite prints, normally `http://localhost:5173`. Vite forwards `/api` requests to Python on port 8000. Keep `VITE_API_BASE_URL` unset for this default setup; remove any old override pointing at port 5000. Restart Vite after changing its configuration. `server/pyproject.toml` retains the project's Python 3.14 requirement; uv can install that interpreter when needed.

## Backend review order and where the SQL lives

Start with `server/queries/auth_queries.py`. This file contains all ten SQL
statements used by the authentication workflow, written as readable multiline
strings. Each statement has a name used in `auth_service.py`:

- `INSERT_LOGIN`: add the password hash to `authentication`.
- `INSERT_READER`: add the reader linked to the generated `login_id`.
- `FIND_LOGIN`: look up the reader and stored password hash by email.
- `UPDATE_PASSWORD`: upgrade an older seed password hash after a successful login.
- `FIND_CURRENT_READER`: use the active session to retrieve that reader's profile.
- `FIND_READER_LOANS`: join loans, books, and authors for that reader.
- `INSERT_SESSION`: remember which reader has logged in and when the login expires.
- `DELETE_SESSION`: end a login, including when logging out.
- `DELETE_EXPIRED_SESSIONS`: remove expired logins.
- `CHECK_SESSION_TABLE`: check whether the session table is already installed.

`%s` means "Python supplies this value." For example,
`cursor.execute(sql.FIND_LOGIN, (email,))` safely supplies the entered email to
`WHERE readers.email = %s`. Password verification happens in Python against the
stored hash. The query does not compare a plaintext password with a database field.

Review the backend in this order:

1. `server/queries/auth_queries.py`: what SQL runs.
2. `server/services/auth_service.py`: when it runs. The account operations are at
   the top in order: register, log in, retrieve reader/loans, log out. Connection,
   session, and setup helpers are below those operations.
3. `server/services/password_service.py`: `hash_password()` creates the stored
   hash; `verify_password()` checks an entered password with the same calculation.
4. `server/routes/auth_route.py`: API endpoints, input checks, and browser cookies.
5. `server/config/db.py`: how Python connects to MySQL.
6. `server/src/main.py`: application startup and route registration.
7. `server/tests/test_auth.py`: checks of the complete flow.

Registration is one transaction: insert a login, obtain its generated ID, insert
the linked reader, then commit. MySQL assigns unique IDs automatically and rejects
duplicate emails. A failed signup rolls back both inserts. Login finds the email,
checks the password, and records that reader's ID in a session. Profile and loan
requests use that session. Logout deletes the session and clears the cookie.

The short compatibility check for the original SHA-256 seed hashes is retained so
existing accounts continue to work. New passwords use one salted scrypt format;
older seed hashes are upgraded on successful login without changing the password.
There is no password reset or database reset as part of this simplification.

For database definitions and initial data, review
`database/library_management_setup.sql`. For the added session table, review
`database/auth_sessions.sql`. Those SQL files define the tables; the query file
contains the statements the running application executes. The query file is Python
containing SQL strings: it is imported by the backend, not run as a SQL setup script.

## Frontend and application reference

### 1. Frontend screens and session handling

`client/src/features/auth/Login.jsx` has **Create an account** and **Back to sign in** controls. Registration collects name, email, password/confirmation, and optional phone/address. It checks password confirmation before submitting. Errors appear beside the form, including duplicate email and invalid login messages. Successful login or registration opens the existing reader dashboard with data returned by Python. The profile displays that reader's name, email, phone, address, and reader ID. New readers naturally have an empty bookshelf/history.

`client/src/App.jsx` selects the login or dashboard screen. Its `features/auth/useSession.js` hook checks the existing cookie session on refresh. It keeps the account in React state, without saving passwords or session tokens in local storage. A rejected session clears the signed-in screen. The visible **Log out** button calls Python to revoke the session and then clears state, returning to the login screen. If logout cannot reach Python, the dashboard stays open and displays an error so a failed logout is not reported as successful.

### 2. `client/src/api/`

`api/auth.js` contains `signIn` and `registerAccount`, which send JSON to Python, then call `getAccount` to retrieve the profile and loans. `signOut` calls logout. Requests include the browser-managed cookie. Error responses include HTTP status so the startup check can distinguish “not signed in” from a service outage. The shared request client is in `api/client.js`; catalog, holds, and librarian requests are grouped in their own API modules.

### 3. `server/src/main.py`

Creates the actual FastAPI application, registers authentication routes under `/api`, and initializes the sessions table on startup. It sets allowed development origins, blocks foreign browser origins for mutations, disables caching of private responses, and returns safe validation/database errors. `GET /api/health` checks the database connection. Python API documentation is available at `http://127.0.0.1:8000/docs` when running.

Feature routers are registered in `server/routes/api.py`. See `server/README.md` for the current catalog, holds, and librarian endpoints. Live readers use database records; fictional data is limited to demo mode.

### 4. `server/routes/auth_route.py`

Validates incoming fields with Pydantic and defines five endpoints:

- `POST /api/auth/register`: creates a reader and signs them in; 201 on success, 409 on duplicate email, 422 on invalid fields.
- `POST /api/auth/login`: checks credentials and creates a session; 204 on success, 401 if rejected.
- `GET /api/readers/me`: returns the profile for the session's reader.
- `GET /api/readers/me/loans`: returns only that reader's current and past loans.
- `POST /api/auth/logout`: deletes the server-side session and expires the cookie; 204 on success.

The API never accepts a reader ID from the browser to choose whose private information to display. The session identifies the reader. Registration cannot assign a staff role or an arbitrary reader ID.

### 5. `server/services/auth_service.py`

Calls the SQL statements in `server/queries/auth_queries.py` and manages transactions. Registration inserts an `authentication` row, uses its generated `login_id` when inserting the `readers` row, and creates the session in the same transaction. A duplicate email rolls back all of those inserts. The session stores a hash of a random token, reader ID, and an 8-hour expiry. The raw token is only in an HTTP-only cookie; logout deletes its hash from MySQL. Signing into another account in the same browser rotates the previous session.

Profile lookup joins `reader_sessions` to `readers`. Loan lookup joins `reserve`, `books`, and `authors`, filtered by the session's `reader_id`. Active/returned loans retain the existing null/non-null `return_date` meaning.

### 6. `server/services/password_service.py`

New passwords use scrypt with a unique random salt. Passwords are never stored as plaintext. The seed SQL already uses `SHA2('LibraryDemo2026!', 256)`; those existing reader accounts can still log in, and their hashes are replaced with scrypt after a successful login. For example, **if those seed records are already in your database**, use `reader01@example.com` with `LibraryDemo2026!`. This compatibility does not accept plaintext or create missing seed readers.

### Other changed files

- `server/config/db.py`: reads `server/.env` from a stable path and adds a connection timeout/default database name.
- `database/auth_sessions.sql`: additive session-table migration. It never drops or resets existing data.
- `server/.env.example`: database and cookie configuration template.
- `server/pyproject.toml` and `server/uv.lock`: server dependencies and reproducible versions.
- `client/vite.config.js`: development proxy from `/api` to Python.
- `client/.env.example`: explains the default proxy and optional API override.
- `client/src/styles/`: small additions for registration, loading state, and the text logout button.
- `client/README.md` and root `README.md`: updated setup information and links to this guide, preserving the existing catalog documentation.
- `.gitignore`: excludes local environment files so credentials do not get committed.
- `server/tests/test_auth.py`: account/session regression tests.
- `docs/authentication.md`: this walkthrough.

## Verify your flow

Create an account with a unique email, then open **My profile** and confirm your own information. Log out, sign in with the same account, and refresh; the profile should remain yours. Log out again and refresh; the login screen should remain. Try a wrong password and duplicate email and confirm clear errors. Create a second reader and confirm the first reader's profile and loans are not shown.

To inspect saved records in MySQL without displaying password hashes or tokens:

```sql
SELECT reader_id, login_id, name, email, phone_no, address FROM readers ORDER BY reader_id DESC;
```

Automated checks:

```powershell
uv run --project server python -m unittest discover -s server/tests -v
cd client
npm test
npm run build
```

The account tests exercise the real HTTP endpoints and SQL transaction flow against an isolated SQLite adapter, including rollback, ownership, session expiry/revocation, hash upgrades, invalid input, and foreign-origin rejection. They never connect to or modify your library database. Real MySQL verification requires your local `server/.env` settings. For HTTPS deployment set `COOKIE_SECURE=true` and configure `FRONTEND_ORIGINS` to the frontend's exact origin; deploy frontend and `/api` on the same site so the session cookie works consistently.
