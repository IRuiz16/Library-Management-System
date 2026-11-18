"""MySQL account transactions. Always derive reader identity from a session."""
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import hashlib
from pathlib import Path
import secrets

from fastapi import HTTPException
from mysql.connector import Error as DatabaseError, IntegrityError

from config.db import connect_db
from services.password_service import hash_password, verify_password

SESSION_SECONDS = 8 * 60 * 60
READER_COLUMNS = 'r.reader_id, r.name, r.email, r.phone_no, r.address'


@contextmanager
def database():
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


def initialize_sessions():
    try:
        with database() as (_, cursor):
            cursor.execute('SELECT 1 FROM reader_sessions LIMIT 0')
            cursor.fetchall()
        return
    except DatabaseError as error:
        if error.errno != 1146:  # Table missing; every other database error matters.
            raise
    migration = Path(__file__).resolve().parents[2] / 'database' / 'auth_sessions.sql'
    with database() as (connection, cursor):
        cursor.execute(migration.read_text(encoding='utf-8'))
        connection.commit()


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode('utf-8')).hexdigest()


def new_session(cursor, reader_id: int, old_token: str | None) -> str:
    if old_token:
        cursor.execute('DELETE FROM reader_sessions WHERE token_hash = %s', (token_hash(old_token),))
    cursor.execute('DELETE FROM reader_sessions WHERE expires_at <= UTC_TIMESTAMP()')
    token = secrets.token_urlsafe(32)
    expiry = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(seconds=SESSION_SECONDS)
    cursor.execute('INSERT INTO reader_sessions (token_hash, reader_id, expires_at) VALUES (%s, %s, %s)',
                   (token_hash(token), reader_id, expiry))
    return token


def register_reader(data, old_token: str | None = None) -> str:
    password = hash_password(data.password)
    try:
        with database() as (connection, cursor):
            # Both account rows and the session commit together, or none do.
            cursor.execute('INSERT INTO authentication (password) VALUES (%s)', (password,))
            login_id = cursor.lastrowid
            cursor.execute(
                'INSERT INTO readers (login_id, email, name, phone_no, address) VALUES (%s, %s, %s, %s, %s)',
                (login_id, data.email, data.name, data.phone_no, data.address))
            token = new_session(cursor, cursor.lastrowid, old_token)
            connection.commit()
            return token
    except IntegrityError as error:
        if error.errno == 1062:
            raise HTTPException(409, 'An account with this email already exists. Please sign in.') from None
        raise


def login_reader(email: str, password: str, old_token: str | None = None) -> str:
    with database() as (connection, cursor):
        cursor.execute('SELECT r.reader_id, a.login_id, a.password FROM readers r '
                       'JOIN authentication a ON a.login_id = r.login_id WHERE r.email = %s', (email,))
        record = cursor.fetchone()
        if not record:
            hash_password(password)
            raise HTTPException(401, 'Your email or password was not accepted. Please try again.')
        if not verify_password(password, record['password']):
            raise HTTPException(401, 'Your email or password was not accepted. Please try again.')
        if not record['password'].startswith('scrypt$'):
            cursor.execute('UPDATE authentication SET password = %s WHERE login_id = %s',
                           (hash_password(password), record['login_id']))
        token = new_session(cursor, record['reader_id'], old_token)
        connection.commit()
        return token


def current_reader(token: str | None):
    if not token or len(token) > 128:
        raise HTTPException(401, 'Please sign in to access your library account.')
    with database() as (_, cursor):
        cursor.execute(f'SELECT {READER_COLUMNS} FROM readers r '
                       'JOIN reader_sessions s ON s.reader_id = r.reader_id '
                       'WHERE s.token_hash = %s AND s.expires_at > UTC_TIMESTAMP()', (token_hash(token),))
        reader = cursor.fetchone()
    if reader is None:
        raise HTTPException(401, 'Your session has expired. Please sign in again.')
    return reader


def reader_loans(reader_id: int):
    with database() as (_, cursor):
        cursor.execute('SELECT v.reserve_id, v.ISBN, b.title, a.name AS author, b.genre, '
                       'v.reserve_date, v.due_date, v.return_date FROM reserve v '
                       'JOIN books b ON b.ISBN = v.ISBN JOIN authors a ON a.auth_id = b.auth_id '
                       'WHERE v.reader_id = %s ORDER BY v.reserve_date DESC, v.reserve_id DESC', (reader_id,))
        return cursor.fetchall()


def logout_reader(token: str | None):
    if token:
        with database() as (connection, cursor):
            cursor.execute('DELETE FROM reader_sessions WHERE token_hash = %s', (token_hash(token),))
            connection.commit()
