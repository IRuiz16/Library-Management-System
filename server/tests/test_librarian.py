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
from mysql.connector import IntegrityError, OperationalError
from test_auth import Connection, Cursor, test_database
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
                CREATE TABLE staff (staff_id INTEGER PRIMARY KEY, login_id INTEGER UNIQUE REFERENCES authentication(login_id),
                    name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE);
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
                CREATE TABLE demo_fine_payments (reader_id INTEGER REFERENCES readers(reader_id),
                    payment_id TEXT, amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
                    PRIMARY KEY (reader_id, payment_id));
                CREATE TABLE book_holds (hold_id INTEGER PRIMARY KEY AUTOINCREMENT,
                    reader_id INTEGER NOT NULL REFERENCES readers(reader_id) ON DELETE CASCADE, ISBN TEXT NOT NULL REFERENCES books(ISBN),
                    status TEXT NOT NULL DEFAULT 'WAITING', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                    active_hold INTEGER GENERATED ALWAYS AS (CASE WHEN status = 'WAITING' THEN 1 ELSE NULL END) STORED);
                CREATE UNIQUE INDEX uq_waiting_book_hold ON book_holds (ISBN, reader_id, active_hold);
                CREATE TABLE reports (report_no INTEGER PRIMARY KEY, staff_id INTEGER, ISBN TEXT);
                CREATE TABLE wrote (auth_id INTEGER, ISBN TEXT REFERENCES books(ISBN) ON DELETE CASCADE);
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
            db.execute("INSERT INTO staff VALUES (1, 100, 'Test Librarian', 'librarian@example.com')")
        for target in ('config.db.connect_db', 'services.librarian_service.connect_db'):
            db_patch = patch(target, lambda: LibraryConnection(self.path))
            db_patch.start()
            self.addCleanup(db_patch.stop)
        init_patch = patch('src.main.initialize_sessions')
        init_patch.start()
        self.addCleanup(init_patch.stop)
        holds_patch = patch('src.main.initialize_holds')
        holds_patch.start()
        self.addCleanup(holds_patch.stop)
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

    def test_librarian_accepts_email_identifier_and_legacy_id(self):
        for body in (
            {'identifier': ' librarian@example.com '},
            {'identifier': 'LIBRARIAN@example.com'},
            {'identifier': '100'},
            {'login_id': 100},
        ):
            with self.subTest(body=body):
                response = self.client.post('/api/librarian/login', json={**body, 'password': 'LibrarianTest123!'})
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(response.json()['librarian']['email'], 'librarian@example.com')
                self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 200)
                self.client.post('/api/librarian/logout')
        for identifier in ('missing@example.com', "x' OR 1=1 --", 'librarian@example.com'):
            response = self.client.post('/api/librarian/login', json={'identifier': identifier, 'password': 'wrong'})
            self.assertEqual(response.status_code, 401, response.text)
        self.assertEqual(self.client.get('/api/librarian/dashboard').status_code, 401)

    def test_create_staff_requires_librarian_and_new_account_can_sign_in(self):
        body = {'name': '  New Librarian  ', 'email': ' NEW@example.com ', 'password': 'StaffTest123!'}
        self.assertEqual(self.client.post('/api/librarian/staff', json=body).status_code, 401)
        self.client.post('/api/auth/register', json={
            'name': 'Reader', 'email': 'reader@example.com', 'password': 'ReaderTest123!',
        })
        self.assertEqual(self.client.post('/api/librarian/staff', json=body).status_code, 401)
        self.login()
        response = self.client.post('/api/librarian/staff', json=body)
        self.assertEqual(response.status_code, 201, response.text)
        created = response.json()
        self.assertEqual(created['name'], 'New Librarian')
        self.assertEqual(created['email'], 'new@example.com')
        self.assertNotIn('password', created)
        self.assertIn({key: created[key] for key in ('staff_id', 'login_id', 'name', 'email')},
                      self.client.get('/api/librarian/staff').json())
        self.client.post('/api/librarian/logout')
        response = self.client.post('/api/librarian/login', json={
            'login_id': created['login_id'], 'password': body['password'],
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.get('/api/librarian/dashboard').json()['librarian']['name'], 'New Librarian')

        self.client.post('/api/librarian/logout')
        response = self.client.post('/api/librarian/login', json={
            'identifier': created['email'], 'password': body['password'],
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.client.get('/api/librarian/dashboard').json()['librarian']['name'], 'New Librarian')

    def test_create_staff_rejects_invalid_input_and_duplicates(self):
        self.login()
        body = {'name': 'New Librarian', 'email': 'new@example.com', 'password': 'StaffTest123!'}
        for invalid in ({'name': '   '}, {'name': 'x' * 81}, {'email': 'bad-email'},
                        {'email': 'x' * 121}, {'password': 'short'}, {'password': 'x' * 129},
                        {'unknown': 'value'}):
            response = self.client.post('/api/librarian/staff', json={**body, **invalid})
            self.assertEqual(response.status_code, 422, response.text)
        for email in ('librarian@example.com', 'LIBRARIAN@example.com'):
            response = self.client.post('/api/librarian/staff', json={**body, 'email': email})
            self.assertEqual(response.status_code, 400, response.text)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM authentication').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM staff').fetchone()[0], 1)

    def test_create_staff_rolls_back_account_on_insert_or_commit_failure(self):
        self.login()
        body = {'name': 'New Librarian', 'email': 'new@example.com', 'password': 'StaffTest123!'}
        original = Cursor.execute
        def reject_staff(cursor, statement, params=()):
            if 'INSERT INTO staff' in statement:
                raise IntegrityError('Duplicate email', errno=1062)
            return original(cursor, statement, params)
        with patch.object(Cursor, 'execute', reject_staff):
            response = self.client.post('/api/librarian/staff', json=body)
            self.assertEqual(response.status_code, 400, response.text)
        class FailingConnection(LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)
        with patch('services.librarian_service.connect_db', lambda: FailingConnection(self.path)):
            response = self.client.post('/api/librarian/staff', json=body)
            self.assertEqual(response.status_code, 503, response.text)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM authentication').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM staff').fetchone()[0], 1)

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

    def test_book_management_routes_require_librarian_and_delegate(self):
        book = {'ISBN': '9780141439518', 'title': 'Pride and Prejudice', 'auth_id': 1,
                'genre': 'Classic fiction', 'summary': None, 'publisher_id': 1, 'publication_year': 2003}
        operations = (
            ('POST', '/api/librarian/books', 'add_books', {'json': book}, book),
            ('PATCH', '/api/librarian/books/9780141439518', 'alter_book', {'json': {'title': 'Updated title'}}, '9780141439518'),
            ('DELETE', '/api/librarian/books/9780141439518', 'delete_book', {}, '9780141439518'),
        )
        for method, path, operation, options, argument in operations:
            with self.subTest(method=method):
                with patch('controllers.book_controller.' + operation, return_value={'ok': True}) as handler:
                    response = self.client.request(method, path, **options)
                    self.assertEqual(response.status_code, 401, response.text)
                    handler.assert_not_called()
        self.login()
        for method, path, operation, options, argument in operations:
            with self.subTest(method=method):
                with patch('controllers.book_controller.' + operation, return_value={'ok': True}) as handler:
                    response = self.client.request(method, path, **options)
                    self.assertEqual(response.status_code, {'POST': 201, 'PATCH': 200, 'DELETE': 204}[method], response.text)
                    handler.assert_called_once()
                    if method == 'POST':
                        self.assertEqual(handler.call_args.args[0].model_dump(), {**book, 'shelf_location': 'New arrivals'})
                    elif method == 'PATCH':
                        self.assertEqual(handler.call_args.args[0], argument)
                        self.assertEqual(handler.call_args.args[1].model_dump(exclude_unset=True), options['json'])
                    else:
                        handler.assert_called_once_with(argument)
        paths = self.client.get('/openapi.json').json()['paths']
        self.assertIn('/api/books', paths)
        self.assertIn('/api/librarian/books', paths)
        self.assertFalse(any('libraian' in path or '/books/books' in path for path in paths))

    def test_alter_book_updates_only_supplied_fields_and_persists(self):
        self.login()
        response = self.client.patch('/api/librarian/books/9780141439518', json={'title': '  Revised title  '})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['title'], 'Revised title')
        self.assertEqual(response.json()['summary'], 'Summary')
        self.assertEqual(response.json()['publication_year'], 2003)
        self.assertEqual(response.json()['total_copies'], 2)
        self.assertEqual(response.json()['available_copies'], 0)
        # A separate request/connection must observe the committed change.
        self.assertEqual(self.client.get('/api/books').json()[0]['title'], 'Revised title')

    def test_alter_book_updates_related_records_and_can_clear_summary(self):
        with test_database(self.path) as db:
            db.execute("INSERT INTO authors VALUES (2, 'New Author')")
            db.execute("INSERT INTO publisher VALUES (2, 'New Publisher')")
        self.login()
        response = self.client.patch('/api/librarian/books/9780141439518', json={
            'auth_id': 2, 'publisher_id': 2, 'genre': 'Fiction', 'publication_year': 2024, 'summary': None,
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['author'], 'New Author')
        self.assertEqual(response.json()['publisher'], 'New Publisher')
        self.assertEqual(response.json()['genre'], 'Fiction')
        self.assertEqual(response.json()['publication_year'], 2024)
        with test_database(self.path) as db:
            self.assertIsNone(db.execute('SELECT summary FROM books').fetchone()[0])

    def test_alter_book_rejects_invalid_bodies_and_isbn(self):
        self.login()
        invalid = ({}, {'title': ''}, {'title': '   '}, {'title': None}, {'title': 'x' * 151},
                   {'genre': None}, {'genre': 'x' * 46}, {'summary': 'x' * 501},
                   {'auth_id': 0}, {'publisher_id': None}, {'publication_year': 32768},
                   {'publication_year': 0}, {'ISBN': '9780000000000'}, {'unknown': 'value'})
        for body in invalid:
            with self.subTest(body=body):
                response = self.client.patch('/api/librarian/books/9780141439518', json=body)
                self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(self.client.patch('/api/librarian/books/not-an-isbn', json={'title': 'New'}).status_code, 422)
        self.assertEqual(self.client.get('/api/books').json()[0]['title'], 'Pride and Prejudice')

    def test_alter_book_rejects_missing_book_author_or_publisher(self):
        self.login()
        response = self.client.patch('/api/librarian/books/9780000000000', json={'title': 'New'})
        self.assertEqual(response.status_code, 404, response.text)
        for field in ('auth_id', 'publisher_id'):
            response = self.client.patch('/api/librarian/books/9780141439518', json={field: 999, 'title': 'New'})
            self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(self.client.get('/api/books').json()[0]['title'], 'Pride and Prejudice')

    def test_alter_book_accepts_unchanged_values_and_parameterizes_text(self):
        self.login()
        response = self.client.patch('/api/librarian/books/9780141439518', json={'title': 'Pride and Prejudice'})
        self.assertEqual(response.status_code, 200, response.text)
        title = "A title', genre = 'injected"
        response = self.client.patch('/api/librarian/books/9780141439518', json={'title': title})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['title'], title)
        self.assertEqual(response.json()['genre'], 'Classic fiction')

    def test_alter_book_rolls_back_when_commit_fails(self):
        self.login()
        class FailingConnection(LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)
        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            response = self.client.patch('/api/librarian/books/9780141439518', json={'title': 'Unsaved title'})
        self.assertEqual(response.status_code, 503, response.text)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT title FROM books').fetchone()[0], 'Pride and Prejudice')

    def add_unused_book(self):
        with test_database(self.path) as db:
            db.execute("INSERT INTO books VALUES ('9780000000000', 'Unused title', 1, 'Fiction', NULL, 1, 2024)")
            db.execute("INSERT INTO wrote VALUES (1, '9780000000000')")

    def test_delete_book_removes_unused_title_and_author_link(self):
        self.add_unused_book()
        self.login()
        response = self.client.delete('/api/librarian/books/9780000000000')
        self.assertEqual(response.status_code, 204, response.text)
        self.assertEqual(response.content, b'')
        self.assertEqual(self.client.get('/api/books?search=9780000000000').json(), [])
        self.assertEqual(self.client.get('/api/books').json()[0]['title'], 'Pride and Prejudice')
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wrote').fetchone()[0], 0)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM authors').fetchone()[0], 1)

    def test_delete_book_rejects_missing_or_invalid_isbn(self):
        self.login()
        self.assertEqual(self.client.delete('/api/librarian/books/9780000000000').status_code, 404)
        self.assertEqual(self.client.delete('/api/librarian/books/not-an-isbn').status_code, 422)

    def test_delete_book_preserves_copies_loans_and_reports(self):
        self.login()
        for reference in ('copy', 'active loan', 'returned loan', 'report'):
            with self.subTest(reference=reference):
                with test_database(self.path) as db:
                    db.execute('DELETE FROM reserve')
                    db.execute('DELETE FROM book_copies')
                    db.execute('DELETE FROM reports')
                    if reference == 'copy':
                        db.execute("INSERT INTO book_copies VALUES (1, '9780141439518', 'A1', 'GOOD')")
                    elif reference == 'report':
                        db.execute("INSERT INTO reports VALUES (1, 1, '9780141439518')")
                    else:
                        returned = '2020-01-10' if reference == 'returned loan' else None
                        db.execute("INSERT INTO reserve VALUES (1, 10, '9780141439518', 1, 1, '2020-01-01', '2020-01-15', ?)", (returned,))
                response = self.client.delete('/api/librarian/books/9780141439518')
                self.assertEqual(response.status_code, 409, response.text)
                self.assertEqual(self.client.get('/api/books').json()[0]['title'], 'Pride and Prejudice')

    def test_delete_book_rolls_back_when_commit_fails(self):
        self.add_unused_book()
        self.login()
        class FailingConnection(LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)
        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            response = self.client.delete('/api/librarian/books/9780000000000')
        self.assertEqual(response.status_code, 503, response.text)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM books').fetchone()[0], 2)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM wrote').fetchone()[0], 1)

    def test_delete_book_handles_foreign_key_conflict(self):
        self.add_unused_book()
        self.login()
        original = Cursor.execute
        def reject_delete(cursor, statement, params=()):
            if statement.startswith('DELETE FROM books'):
                raise IntegrityError('Referenced book', errno=1451)
            return original(cursor, statement, params)
        with patch.object(Cursor, 'execute', reject_delete):
            response = self.client.delete('/api/librarian/books/9780000000000')
        self.assertEqual(response.status_code, 409, response.text)
        self.assertEqual(len(self.client.get('/api/books').json()), 2)
