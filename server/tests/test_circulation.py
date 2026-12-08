"""Exercise librarian circulation and hold fulfillment without a live database."""
from datetime import date, timedelta
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from mysql.connector import OperationalError

import test_librarian
from test_auth import Cursor, test_database
from src.main import app


class CirculationTests(unittest.TestCase):
    login = test_librarian.LibrarianTests.login
    isbn = '9780141439518'
    holds_path = '/api/readers/me/holds'
    checkout_path = '/api/librarian/loans/checkout'

    def setUp(self):
        test_librarian.LibrarianTests.setUp(self)
        execute = Cursor.execute

        def translate_date(cursor, sql, params=()):
            return execute(cursor, sql.replace(
                'DATE_ADD(CURDATE(), INTERVAL 14 DAY)', "date(CURDATE(), '+14 days')"
            ), params)

        adapter = patch.object(Cursor, 'execute', translate_date)
        adapter.start()
        self.addCleanup(adapter.stop)

    def reader_with_hold(self, email):
        reader = TestClient(app)
        self.addCleanup(reader.close)
        response = reader.post('/api/auth/register', json={
            'name': 'Holding Reader', 'email': email, 'password': 'LibraryTest123!',
        })
        self.assertEqual(response.status_code, 201, response.text)
        response = reader.post(self.holds_path, json={'ISBN': self.isbn})
        self.assertEqual(response.status_code, 201, response.text)
        hold = response.json()
        hold['reader_id'] = reader.get('/api/readers/me').json()['reader_id']
        return reader, hold

    def active_holds(self):
        response = self.client.get('/api/librarian/holds/active')
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def checkout(self, reader_id, copy_id):
        return self.client.post(self.checkout_path, json={
            'reader_id': reader_id, 'copy_id': copy_id,
        })

    def test_hold_survives_added_and_returned_copies_until_reader_checkout(self):
        reader, hold = self.reader_with_hold('first@example.com')
        other, other_hold = self.reader_with_hold('second@example.com')
        self.login()
        self.assertEqual([h['hold_id'] for h in self.active_holds()],
                         [hold['hold_id'], other_hold['hold_id']])

        added = self.client.post(f'/api/librarian/books/{self.isbn}/copies', json={
            'shelf_location': 'A3', 'copy_condition': 'GOOD',
        })
        self.assertEqual(added.status_code, 201, added.text)
        self.assertEqual(len(self.active_holds()), 2)
        returned = self.client.post('/api/librarian/loans/1/return')
        self.assertEqual(returned.status_code, 200, returned.text)
        self.assertEqual(len(self.active_holds()), 2)
        self.assertEqual(reader.get(self.holds_path).json()[0]['status'], 'WAITING')

        copies = self.client.get('/api/librarian/copies/available', params={'ISBN': self.isbn})
        self.assertEqual(copies.status_code, 200, copies.text)
        self.assertEqual({c['copy_id'] for c in copies.json()}, {1, added.json()['copy_id']})

        loan = self.checkout(hold['reader_id'], 1)
        self.assertEqual(loan.status_code, 200, loan.text)
        self.assertEqual(reader.get(self.holds_path).json(), [])
        remaining = other.get(self.holds_path).json()
        self.assertEqual(remaining[0]['queue_position'], 1)
        self.assertEqual([h['hold_id'] for h in self.active_holds()], [other_hold['hold_id']])
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT status FROM book_holds WHERE hold_id = ?',
                                        (hold['hold_id'],)).fetchone()[0], 'FULFILLED')
            row = db.execute('SELECT staff_id, due_date FROM reserve WHERE reserve_id = ?',
                             (loan.json()['reserve_id'],)).fetchone()
            self.assertEqual(row, (1, (date.today() + timedelta(days=14)).isoformat()))
        # Search is wired to reader and title data, and excludes fulfilled holds.
        self.assertEqual(self.client.get('/api/librarian/holds/active?q=missing').json(), [])
        self.assertEqual(len(self.client.get('/api/librarian/holds/active?q=second@example.com').json()), 1)

    def test_checkout_for_another_reader_preserves_waiting_hold(self):
        reader, hold = self.reader_with_hold('waiting@example.com')
        self.login()
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 200)
        response = self.checkout(10, 1)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(reader.get(self.holds_path).json()[0]['hold_id'], hold['hold_id'])

    def test_invalid_checkout_and_duplicate_return_preserve_state(self):
        reader, hold = self.reader_with_hold('waiting@example.com')
        self.login()
        for reader_id, copy_id in [(999, 1), (hold['reader_id'], 999),
                                   (hold['reader_id'], 2), (hold['reader_id'], 1)]:
            with self.subTest(reader_id=reader_id, copy_id=copy_id):
                self.assertEqual(self.checkout(reader_id, copy_id).status_code, 400)
        self.assertEqual(reader.get(self.holds_path).json()[0]['status'], 'WAITING')
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 200)
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 400)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM reserve').fetchone()[0], 1)

    def test_failed_commit_rolls_back_loan_and_fulfillment_together(self):
        reader, hold = self.reader_with_hold('waiting@example.com')
        self.login()
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 200)

        class FailingConnection(test_librarian.LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)

        with patch('services.librarian_service.connect_db', lambda: FailingConnection(self.path)):
            response = self.checkout(hold['reader_id'], 1)
        self.assertEqual(response.status_code, 503, response.text)
        self.assertEqual(reader.get(self.holds_path).json()[0]['status'], 'WAITING')
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM reserve').fetchone()[0], 1)

    def test_circulation_routes_require_librarian_session(self):
        operations = [
            ('GET', '/api/librarian/holds/active', {}),
            ('GET', f'/api/librarian/copies/available?ISBN={self.isbn}', {}),
            ('POST', self.checkout_path, {'json': {'reader_id': 10, 'copy_id': 1}}),
            ('POST', '/api/librarian/loans/1/return', {}),
        ]
        reader, _ = self.reader_with_hold('waiting@example.com')
        for client in (self.client, reader):
            for method, path, options in operations:
                with self.subTest(method=method, path=path):
                    self.assertEqual(client.request(method, path, **options).status_code, 401)
