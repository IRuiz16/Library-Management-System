"""Exercise creation and physical inventory through HTTP and real service SQL."""
import unittest
from unittest.mock import patch
from mysql.connector import IntegrityError, OperationalError

import test_librarian
from test_auth import Cursor, test_database


class BookManagementTests(unittest.TestCase):
    setUp = test_librarian.LibrarianTests.setUp
    login = test_librarian.LibrarianTests.login

    def payload(self, **changes):
        book = {'ISBN': '9780000000000', 'title': 'New Book', 'auth_id': 1,
                'genre': 'Fiction', 'publisher_id': 1, 'publication_year': 2024}
        book.update(changes)
        return book

    def test_create_book_persists_and_is_visible_to_shared_catalog(self):
        self.login()
        response = self.client.post('/api/librarian/books', json=self.payload(title='  New Book  '))
        self.assertEqual(response.status_code, 201, response.text)
        book = self.client.get('/api/books/9780000000000').json()
        self.assertEqual(book['title'], 'New Book')
        self.assertEqual(book['author'], 'Jane Austen')
        self.assertEqual(book['publisher'], 'Test Press')
        self.assertEqual(book['auth_id'], 1)
        self.assertEqual(book['publisher_id'], 1)
        self.assertEqual(book['total_copies'], 1)
        self.assertEqual(book['available_copies'], 1)
        copies = self.client.get('/api/librarian/books/9780000000000/copies').json()
        self.assertEqual(len(copies), 1)
        self.assertEqual(copies[0]['shelf_location'], 'New arrivals')
        self.assertEqual(copies[0]['copy_condition'], 'GOOD')
        with test_database(self.path) as db:
            self.assertIsNone(db.execute("SELECT summary FROM books WHERE ISBN='9780000000000'").fetchone()[0])
        self.assertEqual(len(self.client.get('/api/books?search=New Book').json()), 1)

    def test_create_book_rejects_invalid_input_without_writing(self):
        self.login()
        invalid = ({'ISBN': 'abcdefghijklm'}, {'ISBN': '123'}, {'title': ''}, {'title': '   '},
                   {'title': 'x' * 151}, {'genre': ' '}, {'genre': 'x' * 46}, {'summary': 'x' * 501},
                   {'auth_id': 0}, {'publisher_id': -1}, {'publication_year': 0},
                   {'publication_year': 32768}, {'shelf_location': '   '},
                   {'shelf_location': 'x' * 31}, {'unexpected': True})
        for changes in invalid:
            with self.subTest(changes=changes):
                response = self.client.post('/api/librarian/books', json=self.payload(**changes))
                self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(len(self.client.get('/api/books').json()), 1)

    def test_create_book_rejects_duplicates_and_missing_references(self):
        self.login()
        self.assertEqual(self.client.post('/api/librarian/books', json=self.payload(ISBN='9780141439518')).status_code, 409)
        for field in ('auth_id', 'publisher_id'):
            response = self.client.post('/api/librarian/books', json=self.payload(**{field: 999}))
            self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(len(self.client.get('/api/books').json()), 1)

    def test_create_book_handles_constraint_races(self):
        self.login()
        # Simulate a second request winning after the preliminary ISBN check.
        with patch('services.book_service.book_exists', return_value=False):
            response = self.client.post('/api/librarian/books', json=self.payload(ISBN='9780141439518'))
        self.assertEqual(response.status_code, 409, response.text)
        original = Cursor.execute
        def missing_reference(cursor, statement, params=()):
            if 'INSERT INTO books' in statement:
                raise IntegrityError('Foreign key changed', errno=1452)
            return original(cursor, statement, params)
        with patch.object(Cursor, 'execute', missing_reference):
            response = self.client.post('/api/librarian/books', json=self.payload())
        self.assertEqual(response.status_code, 422, response.text)
        self.assertEqual(len(self.client.get('/api/books').json()), 1)

    def test_create_book_rolls_back_failed_commit(self):
        self.login()
        class FailingConnection(test_librarian.LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)
        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            response = self.client.post('/api/librarian/books', json=self.payload())
        self.assertEqual(response.status_code, 503, response.text)
        self.assertEqual(self.client.get('/api/books/9780000000000').status_code, 404)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM book_copies').fetchone()[0], 2)

    def test_create_book_uses_custom_shelf_and_rolls_back_failed_initial_copy(self):
        self.login()
        response = self.client.post('/api/librarian/books', json=self.payload(shelf_location='  A7  '))
        self.assertEqual(response.status_code, 201, response.text)
        copy = self.client.get('/api/librarian/books/9780000000000/copies').json()[0]
        self.assertEqual(copy['shelf_location'], 'A7')
        self.assertEqual(copy['available'], 1)
        original = Cursor.execute
        def fail_initial_copy(cursor, statement, params=()):
            if statement.startswith('INSERT INTO book_copies'):
                raise OperationalError('Initial copy failed', errno=2003)
            return original(cursor, statement, params)
        with patch.object(Cursor, 'execute', fail_initial_copy):
            response = self.client.post('/api/librarian/books', json=self.payload(ISBN='9780000000001'))
        self.assertEqual(response.status_code, 503, response.text)
        self.assertEqual(self.client.get('/api/books/9780000000001').status_code, 404)

    def test_options_and_inventory_require_librarian_not_reader_session(self):
        self.client.post('/api/auth/register', json={'name': 'Reader', 'email': 'reader@example.com', 'password': 'LibraryTest123!'})
        for method, path, body in (
            ('GET', '/api/librarian/books/options', None),
            ('POST', '/api/librarian/books', self.payload()),
            ('GET', '/api/librarian/books/9780141439518/copies', None),
            ('POST', '/api/librarian/books/9780141439518/copies', {'shelf_location': 'A3'}),
            ('PATCH', '/api/librarian/books/9780141439518/copies/2', {'shelf_location': 'A3'}),
            ('DELETE', '/api/librarian/books/9780141439518/copies/2', None),
        ):
            self.assertEqual(self.client.request(method, path, json=body).status_code, 401)
        self.assertEqual(self.client.get('/api/books/9780141439518').status_code, 200)
        self.login()
        options = self.client.get('/api/librarian/books/options').json()
        self.assertEqual(options['authors'][0]['name'], 'Jane Austen')
        self.assertEqual(options['publishers'][0]['name'], 'Test Press')

    def test_copy_lifecycle_updates_shared_availability(self):
        self.login()
        path = '/api/librarian/books/9780141439518/copies'
        response = self.client.post(path, json={'shelf_location': '  B3  '})
        self.assertEqual(response.status_code, 201, response.text)
        copy = response.json()
        self.assertEqual(copy['shelf_location'], 'B3')
        self.assertEqual(copy['copy_condition'], 'GOOD')
        self.assertEqual(copy['available'], 1)
        self.assertEqual(self.client.get('/api/books').json()[0]['available_copies'], 1)
        item = path + '/' + str(copy['copy_id'])
        response = self.client.patch(item, json={'copy_condition': 'REPAIR', 'shelf_location': 'Workshop'})
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['available'], 0)
        self.assertEqual(self.client.get('/api/books').json()[0]['available_copies'], 0)
        self.client.patch(item, json={'copy_condition': 'FAIR'})
        self.assertEqual(self.client.get('/api/books').json()[0]['available_copies'], 1)
        response = self.client.delete(item)
        self.assertEqual(response.status_code, 204, response.text)
        self.assertEqual(self.client.get('/api/books').json()[0]['total_copies'], 2)

    def test_copy_scope_and_borrowing_history_are_preserved(self):
        self.login()
        self.client.post('/api/librarian/books', json=self.payload())
        for method in ('PATCH', 'DELETE'):
            response = self.client.request(method, '/api/librarian/books/9780000000000/copies/2', json={'shelf_location': 'A3'} if method == 'PATCH' else None)
            self.assertEqual(response.status_code, 404, response.text)
        path = '/api/librarian/books/9780141439518/copies/1'
        self.assertEqual(self.client.delete(path).status_code, 409)
        with test_database(self.path) as db:
            db.execute("UPDATE reserve SET return_date='2020-01-10'")
        self.assertEqual(self.client.delete(path).status_code, 409)
        self.assertEqual(len(self.client.get('/api/librarian/books/9780141439518/copies').json()), 2)
        self.assertEqual(self.client.post('/api/librarian/books/9780000000001/copies', json={'shelf_location': 'A3'}).status_code, 404)

    def test_copy_validation_and_failed_transaction(self):
        self.login()
        path = '/api/librarian/books/9780141439518/copies'
        for body in ({}, {'shelf_location': ' '}, {'shelf_location': 'x' * 31}, {'shelf_location': 'A3', 'copy_condition': 'LOST'}, {'shelf_location': 'A3', 'available': True}):
            self.assertEqual(self.client.post(path, json=body).status_code, 422)
        for body in ({}, {'shelf_location': None}, {'copy_condition': None}, {'ISBN': '9780000000000'}):
            self.assertEqual(self.client.patch(path + '/2', json=body).status_code, 422)
        class FailingConnection(test_librarian.LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)
        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            for method, suffix, body in (('POST', '', {'shelf_location': 'NEW'}), ('PATCH', '/2', {'shelf_location': 'NEW'}), ('DELETE', '/2', None)):
                self.assertEqual(self.client.request(method, path + suffix, json=body).status_code, 503)
        copies = self.client.get(path).json()
        self.assertEqual(len(copies), 2)
        self.assertEqual(copies[1]['shelf_location'], 'A2')
