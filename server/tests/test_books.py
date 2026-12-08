"""Exercise the registered book endpoints and real SQL using an isolated database."""
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient
from mysql.connector import OperationalError

from test_auth import Connection, test_database
from src.main import app


class BookTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = str(Path(temp.name) / 'books.sqlite')
        with test_database(self.path) as db:
            db.executescript('''
                CREATE TABLE authors (auth_id INTEGER PRIMARY KEY, name TEXT);
                CREATE TABLE publisher (publisher_id INTEGER PRIMARY KEY, name TEXT);
                CREATE TABLE books (ISBN TEXT PRIMARY KEY, title TEXT, auth_id INTEGER,
                    genre TEXT, summary TEXT, publisher_id INTEGER, publication_year INTEGER);
                CREATE TABLE book_copies (copy_id INTEGER PRIMARY KEY, ISBN TEXT, copy_condition TEXT);
                CREATE TABLE reserve (copy_id INTEGER, return_date TEXT);
                INSERT INTO authors VALUES (1, 'Avery Young');
                INSERT INTO publisher VALUES (1, 'Test Press');
                INSERT INTO books VALUES ('9780000000001', 'The Lantern Archive', 1, 'Mystery', NULL, 1, 2020);
                INSERT INTO books VALUES ('9780000000002', '100% Stories', 1, 'Fiction', 'Summary', 1, 2021);
                INSERT INTO book_copies VALUES (1, '9780000000001', 'GOOD'),
                    (2, '9780000000001', 'GOOD'), (3, '9780000000001', 'REPAIR');
                INSERT INTO reserve VALUES (1, NULL), (2, '2026-01-01'), (2, '2026-02-01');
            ''')
        db_patch = patch('config.db.connect_db', lambda: Connection(self.path))
        db_patch.start()
        self.addCleanup(db_patch.stop)
        init_patch = patch('src.main.initialize_sessions')
        self.initialize = init_patch.start()
        self.addCleanup(init_patch.stop)
        holds_patch = patch('src.main.initialize_holds')
        holds_patch.start()
        self.addCleanup(holds_patch.stop)
        payments_patch = patch('src.main.initialize_fine_payments')
        payments_patch.start()
        self.addCleanup(payments_patch.stop)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)

    def test_startup_keeps_accounts_and_books_registered(self):
        self.initialize.assert_called_once()
        paths = self.client.get('/openapi.json').json()['paths']
        for path in ('/api/auth/login', '/api/readers/me', '/api/books', '/api/books/search/{search_term}'):
            self.assertIn(path, paths)

    def test_catalog_has_frontend_fields_and_correct_availability(self):
        response = self.client.get('/api/books')
        self.assertEqual(response.status_code, 200, response.text)
        books = {book['ISBN']: book for book in response.json()}
        book = books['9780000000001']
        self.assertEqual(book['author'], 'Avery Young')
        self.assertEqual(book['publisher'], 'Test Press')
        self.assertEqual(book['summary'], '')
        self.assertEqual(book['total_copies'], 3)
        self.assertEqual(book['available_copies'], 1)
        self.assertEqual(books['9780000000002']['total_copies'], 0)
        self.assertEqual(books['9780000000002']['available_copies'], 0)

    def test_search_by_partial_title_author_and_exact_isbn(self):
        for term, count in [('lantern', 1), ('Young', 2), ('9780000000001', 1)]:
            with self.subTest(term=term):
                response = self.client.get('/api/books', params={'search': term})
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(len(response.json()), count)
        self.assertEqual(len(self.client.get('/api/books/search/lantern').json()), 1)

    def test_wildcards_are_literal_and_injection_does_not_match(self):
        for term, count in [('%', 1), ('_', 0), ("' OR 1=1 --", 0), ('unknown', 0)]:
            with self.subTest(term=term):
                response = self.client.get('/api/books', params={'search': term})
                self.assertEqual(response.status_code, 200, response.text)
                self.assertEqual(len(response.json()), count)

    def test_database_failure_is_503_instead_of_empty_search_results(self):
        with patch('config.db.connect_db', side_effect=OperationalError('private details', errno=2003)):
            response = self.client.get('/api/books')
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('private details', response.text)
