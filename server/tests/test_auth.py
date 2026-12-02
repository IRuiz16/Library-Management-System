"""HTTP + SQL-flow tests against an isolated SQLite adapter, never your library.

The adapter only translates MySQL placeholders/time expressions and duplicate
errors. The real registration, login, session and reader SQL are exercised.
Run from project root: uv run --project server python -m unittest discover -s server/tests -v
"""
from contextlib import contextmanager
from datetime import date
import hashlib
from pathlib import Path
import sqlite3
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from mysql.connector import IntegrityError, OperationalError

from services.password_service import hash_password, verify_password
from src.main import app


@contextmanager
def test_database(path):
    connection = sqlite3.connect(path)
    try:
        with connection:
            yield connection
    finally:
        connection.close()


class Cursor:
    def __init__(self, connection):
        self.cursor = connection.cursor()

    @property
    def lastrowid(self):
        return self.cursor.lastrowid

    def execute(self, sql, params=()):
        sql = sql.replace(' FOR UPDATE', '').replace('%s', '?').replace('UTC_TIMESTAMP()', "datetime('now')")
        try:
            return self.cursor.execute(sql, params)
        except sqlite3.IntegrityError as error:
            raise IntegrityError(str(error), errno=1062) from error

    def fetchone(self):
        row = self.cursor.fetchone()
        return dict(row) if row else None

    def fetchall(self):
        return [dict(row) for row in self.cursor.fetchall()]

    def close(self):
        self.cursor.close()


class Connection:
    def __init__(self, path):
        self.connection = sqlite3.connect(path)
        self.connection.row_factory = sqlite3.Row
        self.connection.execute('PRAGMA foreign_keys = ON')
        # Support the MySQL fee expressions while keeping this database isolated.
        self.connection.create_function('CURDATE', 0, lambda: date.today().isoformat())
        self.connection.create_function('DATEDIFF', 2,
            lambda end, start: (date.fromisoformat(str(end)[:10]) - date.fromisoformat(str(start)[:10])).days)
        self.connection.create_function('GREATEST', -1, max)

    def cursor(self, dictionary=True):
        return Cursor(self.connection)

    def commit(self):
        self.connection.commit()

    def rollback(self):
        self.connection.rollback()

    def close(self):
        self.connection.close()


class AuthTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = str(Path(self.temp.name) / 'accounts.sqlite')
        with test_database(self.path) as db:
            db.executescript('''
                CREATE TABLE authentication (login_id INTEGER PRIMARY KEY AUTOINCREMENT, password TEXT NOT NULL);
                CREATE TABLE readers (reader_id INTEGER PRIMARY KEY AUTOINCREMENT, login_id INTEGER UNIQUE REFERENCES authentication(login_id),
                    email TEXT NOT NULL UNIQUE COLLATE NOCASE, name TEXT NOT NULL, phone_no TEXT, address TEXT);
                CREATE TABLE reader_sessions (token_hash TEXT PRIMARY KEY, reader_id INTEGER REFERENCES readers(reader_id), expires_at TEXT);
                CREATE TABLE authors (auth_id INTEGER PRIMARY KEY, name TEXT);
                CREATE TABLE books (ISBN TEXT PRIMARY KEY, title TEXT, auth_id INTEGER REFERENCES authors(auth_id), genre TEXT);
                CREATE TABLE reserve (reserve_id INTEGER PRIMARY KEY, reader_id INTEGER REFERENCES readers(reader_id), ISBN TEXT REFERENCES books(ISBN),
                    reserve_date TEXT, due_date TEXT, return_date TEXT);
                INSERT INTO authors VALUES (1, 'Test Author');
                INSERT INTO books VALUES ('1234567890123', 'Test Book', 1, 'Fiction');
            ''')
        self.db_patch = patch('config.db.connect_db', lambda: Connection(self.path))
        self.db_patch.start()
        self.init_patch = patch('src.main.initialize_sessions')
        self.init_patch.start()
        holds_patch = patch('src.main.initialize_holds')
        holds_patch.start()
        self.addCleanup(holds_patch.stop)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.db_patch.stop)
        self.addCleanup(self.init_patch.stop)
        self.addCleanup(self.client.__exit__, None, None, None)

    def register(self, email='alex@example.com', **changes):
        payload = dict(name=' Alex Reader ', email=email, password='LibraryTest123!', phone_no='555-0100', address='Milwaukee')
        payload.update(changes)
        return self.client.post('/api/auth/register', json=payload)

    def query(self, sql, params=()):
        with test_database(self.path) as db:
            return db.execute(sql, params).fetchall()

    def test_registration_persists_reader_and_salted_password(self):
        response = self.register(' ALEX@EXAMPLE.COM ')
        self.assertEqual(response.status_code, 201, response.text)
        self.assertIn('HttpOnly', response.headers['set-cookie'])
        self.assertIn('SameSite=lax', response.headers['set-cookie'])
        self.assertIn('Path=/api', response.headers['set-cookie'])
        profile = self.client.get('/api/readers/me')
        self.assertEqual(profile.status_code, 200)
        self.assertEqual(profile.json()['name'], 'Alex Reader')
        self.assertEqual(profile.json()['email'], 'alex@example.com')
        self.assertNotIn('password', profile.text)
        self.assertNotIn('login_id', profile.json())
        self.assertEqual(profile.headers['cache-control'], 'no-store')
        stored = self.query('SELECT password FROM authentication')[0][0]
        self.assertTrue(stored.startswith('scrypt$'))
        self.assertTrue(verify_password('LibraryTest123!', stored))
        token = self.client.cookies.get('chapter_session')
        self.assertNotEqual(self.query('SELECT token_hash FROM reader_sessions')[0][0], token)
        self.assertEqual(self.client.get('/api/readers/me/loans').json(), [])

    def test_duplicate_email_rolls_back_the_authentication_insert(self):
        self.assertEqual(self.register().status_code, 201)
        self.assertEqual(self.register('ALEX@example.com').status_code, 409)
        self.assertEqual(self.query('SELECT COUNT(*) FROM authentication')[0][0], 1)
        self.assertEqual(self.query('SELECT COUNT(*) FROM readers')[0][0], 1)
        self.assertEqual(self.query('SELECT COUNT(*) FROM reader_sessions')[0][0], 1)

    def test_logout_revokes_cookie_and_token_then_login_restores_account(self):
        self.register()
        old_token = self.client.cookies.get('chapter_session')
        self.assertEqual(self.client.post('/api/auth/logout').status_code, 204)
        self.assertIsNone(self.client.cookies.get('chapter_session'))
        self.assertEqual(self.client.get('/api/readers/me').status_code, 401)
        self.assertEqual(self.client.get('/api/readers/me', headers={'Cookie': f'chapter_session={old_token}'}).status_code, 401)
        self.assertEqual(self.client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'wrong'}).status_code, 401)
        self.assertEqual(self.client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'LibraryTest123!'}).status_code, 204)
        self.assertEqual(self.client.get('/api/readers/me').json()['email'], 'alex@example.com')
        self.assertNotEqual(old_token, self.client.cookies.get('chapter_session'))

    def test_users_only_see_their_own_profile_and_loans(self):
        self.register()
        reader_one = self.client.get('/api/readers/me').json()['reader_id']
        token_one = self.client.cookies.get('chapter_session')
        with test_database(self.path) as db:
            db.execute('INSERT INTO reserve VALUES (1, ?, ?, ?, ?, NULL)',
                       (reader_one, '1234567890123', str(date.today()), str(date.today())))
        self.assertEqual(self.register('other@example.com', name='Other Reader').status_code, 201)
        self.assertEqual(self.client.get('/api/readers/me?reader_id=1').json()['name'], 'Other Reader')
        self.assertEqual(self.client.get('/api/readers/me/loans?reader_id=1').json(), [])
        self.assertEqual(self.client.get('/api/readers/1').status_code, 404)
        # Replaced sessions cannot be reused after signing into another account.
        self.assertEqual(self.client.get('/api/readers/me', headers={'Cookie': f'chapter_session={token_one}'}).status_code, 401)
        self.client.post('/api/auth/login', json={'email': 'alex@example.com', 'password': 'LibraryTest123!'})
        loans = self.client.get('/api/readers/me/loans').json()
        self.assertEqual(len(loans), 1)
        self.assertEqual(loans[0]['title'], 'Test Book')

    def test_seed_sha256_password_is_upgraded_on_successful_login(self):
        legacy = hashlib.sha256(b'LibraryDemo2026!').hexdigest()
        with test_database(self.path) as db:
            db.execute('INSERT INTO authentication VALUES (50, ?)', (legacy,))
            db.execute("INSERT INTO readers VALUES (50, 50, 'seed@example.com', 'Seed Reader', NULL, NULL)")
        response = self.client.post('/api/auth/login', json={'email': 'seed@example.com', 'password': 'LibraryDemo2026!'})
        self.assertEqual(response.status_code, 204)
        self.assertTrue(self.query('SELECT password FROM authentication WHERE login_id=50')[0][0].startswith('scrypt$'))

    def test_loan_fees_are_25_cents_per_calendar_day_and_stop_on_return(self):
        from datetime import timedelta
        self.register()
        reader_id = self.client.get('/api/readers/me').json()['reader_id']
        today = date.today()
        cases = [
            (1, today + timedelta(days=2), None, 0, 0),
            (2, today, None, 0, 0),
            (3, today - timedelta(days=1), None, 1, 25),
            (4, today - timedelta(days=4), None, 4, 100),
            (5, date(2024, 2, 28), date(2024, 3, 2), 3, 75),
            (6, date(2024, 3, 2), date(2024, 3, 2), 0, 0),
            (7, date(2024, 3, 2), date(2024, 3, 1), 0, 0),
            (8, date(2026, 1, 31), date(2026, 2, 2), 2, 50),
        ]
        with test_database(self.path) as db:
            for reserve_id, due, returned, _, _ in cases:
                db.execute('INSERT INTO reserve VALUES (?, ?, ?, ?, ?, ?)',
                    (reserve_id, reader_id, '1234567890123', '2024-01-01',
                     due.isoformat(), returned.isoformat() if returned else None))
        response = self.client.get('/api/readers/me/loans')
        self.assertEqual(response.status_code, 200)
        loans = {loan['reserve_id']: loan for loan in response.json()}
        for reserve_id, _, _, expected_days, expected_cents in cases:
            with self.subTest(reserve_id=reserve_id):
                self.assertEqual(loans[reserve_id]['days_overdue'], expected_days)
                self.assertEqual(loans[reserve_id]['late_fee_cents'], expected_cents)
        self.assertEqual(sum(loan['late_fee_cents'] for loan in loans.values()), 250)

        # Another reader must not see this reader's loans or fees.
        self.register('second@example.com', name='Second Reader')
        self.assertEqual(self.client.get('/api/readers/me/loans').json(), [])

    def test_invalid_input_and_unknown_credentials(self):
        for changes in ({'password': 'short'}, {'email': 'invalid'}, {'name': '   '}, {'name': 'x' * 81}, {'reader_id': 1}):
            with self.subTest(changes=changes):
                response = self.register(**changes)
                self.assertEqual(response.status_code, 422)
                self.assertNotIn('"input"', response.text)
        self.assertEqual(self.query('SELECT COUNT(*) FROM readers')[0][0], 0)
        response = self.client.post('/api/auth/login', json={'email': "alex'OR'1'='1@example.com", 'password': 'LibraryTest123!'})
        self.assertEqual(response.status_code, 401)

    def test_expired_and_forged_sessions_are_rejected(self):
        self.register()
        with test_database(self.path) as db:
            db.execute("UPDATE reader_sessions SET expires_at='2000-01-01 00:00:00'")
        self.assertEqual(self.client.get('/api/readers/me').status_code, 401)
        self.assertEqual(self.client.get('/api/readers/me/loans').status_code, 401)
        self.assertEqual(self.client.get('/api/readers/me', headers={'Cookie': 'chapter_session=forged'}).status_code, 401)

    def test_cross_origin_mutations_are_rejected(self):
        response = self.client.post('/api/auth/register', headers={'Origin': 'https://untrusted.example'}, json={})
        self.assertEqual(response.status_code, 403)
        response = self.client.post('/api/auth/logout', headers={'Sec-Fetch-Site': 'cross-site'})
        self.assertEqual(response.status_code, 403)

    def test_database_failures_return_a_safe_error(self):
        with patch('config.db.connect_db', side_effect=OperationalError('private database details', errno=2003)):
            response = self.register()
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('private database details', response.text)

    def test_passwords_are_salted_and_never_accept_plaintext(self):
        first = hash_password('LibraryTest123!')
        self.assertNotEqual(first, hash_password('LibraryTest123!'))
        self.assertFalse(verify_password('wrong', first))
        self.assertFalse(verify_password('LibraryTest123!', 'LibraryTest123!'))
        self.assertFalse(verify_password('LibraryTest123!', 'scrypt$bad$bad'))

    def test_startup_reuses_an_existing_session_table(self):
        from services.auth_service import initialize_sessions
        initialize_sessions()
        self.assertEqual(self.query('SELECT COUNT(*) FROM reader_sessions')[0][0], 0)


if __name__ == '__main__':
    unittest.main()

