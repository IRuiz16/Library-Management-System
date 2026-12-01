# Library Management System – Authentication and Application Setup

This change connects the existing React library portal to a FastAPI/MySQL backend. It supports reader registration, reader login, librarian login, session management, and logout while preserving the existing catalog, loan/history, and librarian management functionality.

## Start the application

From the **Library-Management-System project root**:

### 1. Configure the backend

Copy `server/.env.example` to `server/.env`.

Fill in your existing MySQL username, password, and database name. Also configure your session secret.

Example:

```env
DB_HOST=localhost
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=library_management

SESSION_SECRET=your-generated-random-secret
```

Generate a secure session secret using OpenSSL:

```cmd
openssl rand -hex 32
```

If OpenSSL is unavailable in CMD, use:

```cmd
python -c "import secrets; print(secrets.token_hex(32))"
```

Copy the generated value into `SESSION_SECRET`.

Important:
- Keep `server/.env` private.
- Do not commit it to GitHub.
- Do not put database passwords or session secrets in React environment variables.
- Keep the same session secret between server restarts. Changing it can invalidate existing sessions.

### 2. Preserve your existing database

Keep your existing database.

**Do not rerun `database/library_management_setup.sql` just to enable authentication.** That script drops and recreates the database.

The authentication setup creates the required session table if it does not already exist. If your MySQL account cannot create tables, run `database/auth_sessions.sql` once in MySQL Workbench with the correct database selected.

### 3. Start the backend

Open CMD in the project root:

```cmd
uv sync --project server --group dev
uv run --project server uvicorn src.main:app --app-dir server --reload
```

The FastAPI backend runs on port 8000.

### 4. Start the frontend

Open a second CMD window:

```cmd
cd client
npm install
npm run dev
```

Open the URL Vite prints, normally:

```text
http://localhost:5173
```

Vite forwards `/api` requests to the Python backend on port 8000.

Keep `VITE_API_BASE_URL` unset for this default setup. Remove any old override pointing to port 5000 and restart Vite after changing its configuration.

The server dependencies and Python version are managed through `server/pyproject.toml` and `server/uv.lock`.

---

## Backend review order and where the SQL lives

Start with `server/queries/auth_queries.py`.

This file contains the SQL statements used by the reader authentication workflow. Each statement has a name used in `auth_service.py`:

- `INSERT_LOGIN`: Adds a password hash to `authentication`.
- `INSERT_READER`: Adds the reader linked to the generated `login_id`.
- `FIND_LOGIN`: Looks up a reader and stored password hash by email.
- `UPDATE_PASSWORD`: Upgrades an older seed password hash after a successful login.
- `FIND_CURRENT_READER`: Retrieves the reader profile using the active session.
- `FIND_READER_LOANS`: Joins loans, books, and authors for that reader.
- `INSERT_SESSION`: Records which reader has logged in and when the session expires.
- `DELETE_SESSION`: Ends a login, including during logout.
- `DELETE_EXPIRED_SESSIONS`: Removes expired logins.
- `CHECK_SESSION_TABLE`: Checks whether the session table is installed.

`%s` means Python supplies the value safely. For example:

```python
cursor.execute(sql.FIND_LOGIN, (email,))
```

The entered email is supplied as a parameter rather than inserted directly into the SQL statement.

Review the backend in this order:

1. `server/queries/auth_queries.py`: What SQL runs.
2. `server/services/auth_service.py`: When the SQL runs and how authentication transactions work.
3. `server/services/password_service.py`: How passwords are hashed and verified.
4. `server/routes/auth_route.py`: Reader authentication endpoints and browser cookies.
5. `server/config/db.py`: How Python connects to MySQL and loads environment variables.
6. `server/src/main.py`: Application startup, middleware, and route registration.
7. `server/tests/test_auth.py`: Authentication and session regression tests.

### Reader registration and login

Registration is performed as one transaction:

1. Insert a new login into `authentication`.
2. Obtain the generated `login_id`.
3. Insert the linked reader into `readers`.
4. Create the reader's session.
5. Commit the transaction.

If registration fails, the transaction rolls back.

Readers register through the public registration form. New accounts are reader accounts; public registration cannot assign a librarian role or an arbitrary reader ID.

Reader login uses an email address and password. The backend verifies the password and creates a session.

### Librarian login

Librarians use the librarian login workflow.

They can log in using either:
- Their numeric librarian Login ID.
- Their registered email address.

The backend checks the supplied credentials against the staff and authentication records.

The librarian session stores the authenticated librarian's login ID, staff ID, and name. Librarian-only endpoints check the session before returning protected information.

Reader and librarian authentication are separate workflows. A reader cannot gain librarian access simply by registering an account.

### Password storage

New passwords use the salted scrypt format provided by `password_service.py`.

The existing seed accounts use SHA-256 hashes. A compatibility check allows those accounts to log in, and their password hashes are upgraded to scrypt after a successful login.

For example, if the original seed records are already in your database:

```text
Email: reader01@example.com
Password: LibraryDemo2026!
```

This compatibility does not accept plaintext passwords or create missing seed accounts.

There is no password reset or database reset as part of this authentication change.

---

## Frontend and application reference

The frontend is organized into smaller files so that authentication, pages, and reusable components are easier to maintain.

### 1. `client/src/App.jsx`

`App.jsx` manages the overall application session and determines which screen to display.

It:
- Checks whether a librarian or reader session already exists when the application loads.
- Displays the login page when nobody is signed in.
- Opens the librarian dashboard for authenticated librarians.
- Opens the reader dashboard for authenticated readers.
- Handles logout and session expiration.
- Keeps the current account in React state rather than saving passwords or session tokens in local storage.

### 2. `client/src/pages/`

Contains the main application screens.

- `Login.jsx`: Reader login, reader registration, and librarian login.
- `ReaderDashboard.jsx`: Reader profile, catalog access, and loan/history screens.
- `LibrarianDashboard.jsx`: Librarian dashboard, reports, catalog management, and staff management.

### 3. `client/src/components/`

Contains reusable interface components.

Examples:
- `Brand.jsx`: Application branding and logo components.
- `DashboardHeader.jsx`: Shared dashboard header.
- `Status.jsx`: Status display components.
- `BookCover.jsx`: Book cover display.
- `LogoutButton.jsx`: Logout control.
- `SearchBooks.jsx`: Book search interface.

The `components/librarian/` folder contains components specifically used by librarian functionality, such as:

- `LibrarianCatalog.jsx`
- `StaffManagement.jsx`
- `CopyInventory.jsx`
- `BookForm.jsx`
- `InventoryDialog.jsx`

### 4. `client/src/api.js`

Contains the frontend API functions used to communicate with FastAPI.

Examples include:
- `signIn`: Reader login.
- `registerAccount`: Reader registration.
- `signInLibrarian`: Librarian login.
- `signOut`: Logout.
- `getAccount`: Retrieve the current reader.
- `getLibrarianDashboard`: Retrieve librarian dashboard data.
- `getAllStaff`: Retrieve staff members.
- `createStaff`: Create a librarian account.
- Catalog, copy inventory, loan, and search functions.

Requests include the browser-managed session cookie.

Error responses include HTTP status codes so the frontend can distinguish invalid credentials from a backend service outage.

### 5. `client/src/data.js`

Contains frontend helper functions and demo data.

Examples include date formatting, loan calculations, and demo account information.

Demo accounts are separate from live database accounts.

### 6. `server/src/main.py`

Creates the FastAPI application and registers the backend routes.

It also:
- Configures CORS and allowed development origins.
- Initializes required session infrastructure.
- Configures session handling using `SESSION_SECRET`.
- Disables caching of private responses.
- Provides safe validation and database errors.
- Exposes `GET /api/health` to check the database connection.

Python API documentation is available at:

```text
http://127.0.0.1:8000/docs
```

### 7. `server/routes/auth_route.py`

Defines the reader authentication endpoints:

- `POST /api/auth/register`: Creates a reader and signs them in.
- `POST /api/auth/login`: Checks reader credentials and creates a session.
- `GET /api/readers/me`: Returns the current reader profile.
- `GET /api/readers/me/loans`: Returns the current reader's loans.
- `POST /api/auth/logout`: Ends the reader session.

The librarian authentication endpoints are defined separately in:

`server/routes/librarian_route.py`

They include librarian login, dashboard access, staff listing, and staff creation.

Protected librarian endpoints verify that the request has an authenticated librarian session.

### 8. Staff management

Staff management is available through the librarian dashboard.

Librarians can:
- View existing staff members.
- Create new librarian accounts.

New staff accounts are created through the backend and linked to authentication records.

Public reader registration does not create staff accounts. Staff creation is restricted to authenticated librarians.

---

## Other important files

- `server/config/db.py`: MySQL connection configuration and environment loading.
- `server/.env.example`: Backend environment variable template.
- `database/auth_sessions.sql`: Additive session-table migration.
- `database/library_management_setup.sql`: Original database schema and seed data. This script drops and recreates the database.
- `server/pyproject.toml`: Backend dependencies and Python version.
- `server/uv.lock`: Locked backend dependency versions.
- `client/vite.config.js`: Development proxy from `/api` to Python.
- `client/.env.example`: Frontend API configuration reference.
- `client/src/App.css`: Main application styling.
- `.gitignore`: Excludes local environment files and other generated files.
- `server/tests/test_auth.py`: Reader authentication and session regression tests.

---

## Verify your flow

### Reader testing

1. Open the application.
2. Create a reader account using a unique email.
3. Confirm that registration opens the reader dashboard.
4. Open My Profile and verify the reader's information.
5. Log out.
6. Log in again using the same email and password.
7. Refresh the page and confirm the session remains active.
8. Try an incorrect password and confirm that login is rejected.
9. Try registering with an existing email and confirm that a duplicate-email error appears.

### Librarian testing

1. Open the application.
2. Log in using an existing librarian Login ID and password.
3. Log out.
4. Log in using the same librarian's email address and password.
5. Confirm that both methods open the librarian dashboard.
6. Open Staff Management and verify that existing staff members appear.
7. Create a new librarian account.
8. Log out and verify that the new account can log in.

### Session testing

- Refresh the application while signed in and confirm the correct dashboard appears.
- Log out and refresh; the login screen should remain.
- Confirm that a reader cannot access librarian-only endpoints.
- Confirm that a librarian cannot access another user's private reader information by changing an ID in a request.

### Inspect reader records in MySQL

To inspect reader information without displaying password hashes or session tokens:

```sql
SELECT
    reader_id,
    login_id,
    name,
    email,
    phone_no,
    address
FROM readers
ORDER BY reader_id DESC;
```

### Inspect staff records in MySQL

```sql
SELECT
    staff_id,
    login_id,
    name,
    email
FROM staff
ORDER BY staff_id DESC;
```

---

## Automated checks

From the project root:

```cmd
uv run --project server python -m unittest discover -s server/tests -v
```

Then run the frontend checks:

```cmd
cd client
node --test catalog.test.js
npm run build
```

The authentication tests exercise the HTTP endpoints and SQL transaction flow against an isolated SQLite adapter. They do not connect to or modify your library database.

Real MySQL verification requires your local `server/.env` settings.

For HTTPS deployment:
- Set `COOKIE_SECURE=true`.
- Configure `FRONTEND_ORIGINS` to the frontend's exact origin.
- Deploy the frontend and `/api` on the same site so the session cookie works consistently.