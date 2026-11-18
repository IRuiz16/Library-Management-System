"""Reader account operations. The SQL statements are in queries/auth_queries.py."""
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path
import secrets

from fastapi import HTTPException
from mysql.connector import Error as DatabaseError, IntegrityError

from config.db import connect_db
from queries import auth_queries as sql
from services.password_service import hash_password, verify_password

SESSION_SECONDS = 8 * 60 * 60


# Read these account operations first.
def register_reader(data, old_token: str | None = None) -> str:
    """Create a login and reader together, then sign in the new reader."""
    password_hash = hash_password(data.password)
    try:
        with database() as (connection, cursor):
            # MySQL generates login_id and reader_id; the user never chooses them.
            cursor.execute(sql.INSERT_LOGIN, (password_hash,))
            login_id = cursor.lastrowid

            cursor.execute(sql.INSERT_READER,
                           (login_id, data.email, data.name, data.phone_no, data.address))
            reader_id = cursor.lastrowid

            token = new_session(cursor, reader_id, old_token)
            connection.commit()
            return token
    except IntegrityError as error:
        # The database's UNIQUE email constraint also catches simultaneous signups.
        # database() rolls back the login insert if the reader insert fails.
        if error.errno == 1062:
            raise HTTPException(409, 'An account with this email already exists. Please sign in.') from None
        raise


def login_reader(email: str, password: str, old_token: str | None = None) -> str:
    """Find the email, check the password, and remember this reader's ID."""
    with database() as (connection, cursor):
        cursor.execute(sql.FIND_LOGIN, (email,))
        reader = cursor.fetchone()

        if reader is None:
            # Do similar password work for unknown emails as for existing ones.
            hash_password(password)
            raise HTTPException(401, 'Your email or password was not accepted. Please try again.')
        if not verify_password(password, reader['password']):
            raise HTTPException(401, 'Your email or password was not accepted. Please try again.')

        # Existing SQL seed accounts use an older hash format. Preserve their
        # passwords while moving them to the same format as newly created accounts.
        if not reader['password'].startswith('scrypt$'):
            cursor.execute(sql.UPDATE_PASSWORD,
                           (hash_password(password), reader['login_id']))

        token = new_session(cursor, reader['reader_id'], old_token)
        connection.commit()
        return token


def current_reader(token: str | None):
    """Return the profile belonging to the browser's active login session."""
    if not token or len(token) > 128:
        raise HTTPException(401, 'Please sign in to access your library account.')
    with database() as (_, cursor):
        cursor.execute(sql.FIND_CURRENT_READER, (token_hash(token),))
        reader = cursor.fetchone()
    if reader is None:
        raise HTTPException(401, 'Your session has expired. Please sign in again.')
    return reader


def reader_loans(reader_id: int):
    """The route supplies the signed-in reader's ID, not an ID from the browser."""
    with database() as (_, cursor):
        cursor.execute(sql.FIND_READER_LOANS, (reader_id,))
        return cursor.fetchall()


def logout_reader(token: str | None):
    """Remove the saved login session. The route also clears its browser cookie."""
    if token:
        with database() as (connection, cursor):
            cursor.execute(sql.DELETE_SESSION, (token_hash(token),))
            connection.commit()


# Supporting code: connection cleanup, browser sessions, and first-time setup.
@contextmanager
def database():
    """Open a connection, undo failed transactions, and always close it."""
    connection = connect_db()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        yield connection, cursor
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()


def token_hash(token: str) -> str:
    # A session token identifies a login. It is separate from the user's password.
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


def new_session(cursor, reader_id: int, old_token: str | None) -> str:
    """Save which reader is logged in for the next eight hours."""
    if old_token:
        cursor.execute(sql.DELETE_SESSION, (token_hash(old_token),))
    cursor.execute(sql.DELETE_EXPIRED_SESSIONS)

    token = secrets.token_urlsafe(32)
    expiry = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(seconds=SESSION_SECONDS)
    cursor.execute(sql.INSERT_SESSION, (token_hash(token), reader_id, expiry))
    return token


def initialize_sessions():
    """Reuse the session table, or create it on the first startup."""
    try:
        with database() as (_, cursor):
            cursor.execute(sql.CHECK_SESSION_TABLE)
            cursor.fetchall()
        return
    except DatabaseError as error:
        if error.errno != 1146:  # Only a missing table needs initialization.
            raise
    migration = Path(__file__).resolve().parents[2] / 'database' / 'auth_sessions.sql'
    with database() as (connection, cursor):
        cursor.execute(migration.read_text(encoding='utf-8'))
        connection.commit()
