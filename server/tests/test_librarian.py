"""Check both roles against real service SQL in an isolated SQLite database."""
from datetime import date
import hashlib
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from test_auth import Connection, test_database
from src.main import app


class LibraryConnection(Connection):
    def __init__(self, path):
        super().__init__(path)
        self.connection.create_function('CURDATE', 0, lambda: date.today().isoformat())
        self.connection.create_function('SHA2', 2, lambda value, bits: hashlib.sha256(value.encode()).hexdigest())


class LibrarianTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = str(Path(temp.name) / 'library.sqlite')
        with test_database(self.path) as db:
            db.executescript('''
                CREATE TABLE authentication (login_id INTEGER PRIMARY KEY AUTOINCREMENT, password TEXT NOT NULL);
                CREATE TABLE staff (staff_id INTEGER PRIMARY KEY, login_id INTEGER, name TEXT);
                CREATE TABLE readers (reader_id INTEGER PRIMARY KEY AUTOINCREMENT, login_id INTEGER,
                    email TEXT UNIQUE, name TEXT, phone_no TEXT, address TEXT);
                CREATE TABLE reader_sessions (token_hash TEXT PRIMARY KEY, reader_id INTEGER, expires_at TEXT);
                CREATE TABLE authors (auth_id INTEGER PRIMARY KEY, name TEXT);
                CREATE TABLE publisher (publisher_id INTEGER PRIMARY KEY, name TEXT);
                CREATE TABLE books (ISBN TEXT PRIMARY KEY, title TEXT, auth_id INTEGER, genre TEXT,
                    summary TEXT, publisher_id INTEGER, publication_year INTEGER);
                CREATE TABLE book_copies (copy_id INTEGER PRIMARY KEY, ISBN TEXT, shelf_location TEXT, copy_condition TEXT);
                CREATE TABLE reserve (reserve_id INTEGER PRIMARY KEY, reader_id INTEGER, ISBN TEXT,
                    copy_id INTEGER, staff_id INTEGER, reserve_date TEXT, due_date TEXT, return_date TEXT);
                CREATE TABLE reports (report_no INTEGER PRIMARY KEY, staff_id INTEGER);
                CREATE VIEW book_availability AS
                    SELECT c.ISBN, COUNT(*) AS total_copies,
                        SUM(CASE WHEN c.copy_condition <> 'REPAIR' AND NOT EXISTS (
                            SELECT 1 FROM reserve r WHERE r.copy_id=c.copy_id AND r.return_date IS NULL
                        ) THEN 1 ELSE 0 END) AS available_copies
                    FROM book_copies c GROUP BY c.ISBN;
                CREATE VIEW overdue_loans AS
                    SELECT r.reserve_id, rd.name AS reader_name, b.title, r.copy_id,
                        r.reserve_date, r.due_date, 1 AS days_overdue
                    FROM reserve r JOIN readers rd ON rd.reader_id=r.reader_id
                    JOIN books b ON b.ISBN=r.ISBN
                    WHERE r.return_date IS NULL AND r.due_date < date('now');
                INSERT INTO authors VALUES (1, 'Jane Austen');
                INSERT INTO publisher VALUES (1, 'Test Press');
                INSERT INTO books VALUES ('9780141439518', 'Pride and Prejudice', 1, 'Classic fiction', 'Summary', 1, 2003);
                INSERT INTO book_copies VALUES (1, '9780141439518', 'A1', 'GOOD'),
                    (2, '9780141439518', 'A2', 'REPAIR');
                INSERT INTO readers VALUES (10, NULL, 'seed@example.com', 'Seed Reader', NULL, NULL);
                INSERT INTO reserve VALUES (1, 10, '9780141439518', 1, 1, '2020-01-01', '2020-01-15', NULL);
            ''')
            db.execute('INSERT INTO authentication VALUES (100, ?)', (hashlib.sha256(b'LibrarianTest123!').hexdigest(),))
            db.execute("INSERT INTO staff VALUES (1, 100, 'Test Librarian')")
        for target in ('services.auth_service.connect_db', 'services.librarian_service.connect_db'):
            db_patch = patch(target, lambda: LibraryConnection(self.path))
            db_patch.start()
            self.addCleanup(db_patch.stop)
        init_patch = patch('src.main.initialize_sessions')
        init_patch.start()
        self.addCleanup(init_patch.stop)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def login(self):
        response = self.client.post('/api/librarian/login', json={'login_id': 100, 'password': 'LibrarianTest123!'})
        self.assertEqual(response.status_code, 200, response.text)
        return response

    def test_librarian_login_restores_dashboard_and_logout_blocks_access(self):
        self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 401)
        response = self.login()
        self.assertIn('librarian_session=', response.headers['set-cookie'])
        self.assertIn('path=/api', response.headers['set-cookie'].lower())
        dashboard = self.client.get('/api/librarian/dashboard')
        self.assertEqual(dashboard.status_code, 200, dashboard.text)
        data = dashboard.json()
        self.assertEqual(data['librarian']['name'], 'Test Librarian')
        self.assertEqual(data['stats']['totalBooks'], 1)
        self.assertEqual(data['catalog'][0]['copiesTotal'], 2)
        self.assertEqual(data['catalog'][0]['copiesAvailable'], 0)
        self.assertEqual(data['loans'][0]['readerName'], 'Seed Reader')
        self.assertEqual(dashboard.headers['cache-control'], 'no-store')
        self.assertEqual(self.client.get('/api/readers/me').status_code, 401)
        # A fresh page/client can restore the librarian with the signed cookie.
        with TestClient(app) as restored:
            restored.cookies.update(self.client.cookies)
            self.assertEqual(restored.get('/api/librarian/dashboard').status_code, 200)
        self.assertEqual(self.client.post('/api/librarian/logout').status_code, 200)
        self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 401)

    def test_searches_reports_and_inspection_remain_available(self):
        self.login()
        for path, query, key, expected in (
            ('catalog', 'Austen', 'title', 'Pride and Prejudice'),
            ('loans', 'Seed', 'readerName', 'Seed Reader'),
            ('members', 'seed@example.com', 'name', 'Seed Reader'),
        ):
            response = self.client.get('/api/librarian/search/' + path, params={'q': query})
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()[0][key], expected)
            self.assertEqual(self.client.get('/api/librarian/search/' + path, params={'q': 'missing'}).json(), [])
        for path in ('overdue', 'reports/most-borrowed', 'reports/genres', 'reports/readers',
                     'reports/staff-activity', 'inspection', 'staff'):
            response = self.client.get('/api/librarian/' + path)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertIsInstance(response.json(), list)
        self.assertEqual(self.client.get('/api/librarian/inspection').json()[0]['copy_condition'], 'REPAIR')

    def test_reader_registration_catalog_and_librarian_sessions_do_not_collide(self):
        response = self.client.post('/api/auth/register', json={
            'name': 'New Reader', 'email': 'new@example.com', 'password': 'ReaderTest123!',
        })
        self.assertEqual(response.status_code, 201, response.text)
        reader_token = self.client.cookies.get('chapter_session')
        self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 401)
        self.assertEqual(self.client.get('/api/readers/me/loans').json(), [])
        self.assertEqual(self.client.get('/api/books').json()[0]['available_copies'], 0)
        self.login()
        self.assertEqual(self.client.cookies.get('chapter_session'), reader_token)
        self.client.post('/api/librarian/logout')
        self.assertEqual(self.client.get('/api/readers/me').json()['name'], 'New Reader')
        self.login()
        self.client.post('/api/auth/logout')
        self.assertEqual(self.client.get('/api/readers/me').status_code, 401)
        self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 200)

    def test_invalid_login_and_reader_cookie_cannot_authorize_librarian(self):
        response = self.client.post('/api/librarian/login', json={'login_id': 100, 'password': 'wrong'})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(self.client.get('/api/librarian/search/catalog').status_code, 401)
        self.client.cookies.set('librarian_session', 'forged')
        self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 401)
