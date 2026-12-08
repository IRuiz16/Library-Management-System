"""Reader hold ownership, availability, queue order, and transaction tests."""
import unittest
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient
from mysql.connector import IntegrityError, OperationalError

import test_librarian
from test_auth import Cursor, test_database
from services.hold_service import initialize_holds
from src.main import app


class HoldTests(unittest.TestCase):
    setUp = test_librarian.LibrarianTests.setUp
    login = test_librarian.LibrarianTests.login
    path_prefix = '/api/readers/me/holds'
    isbn = '9780141439518'

    def reader(self, email='reader@example.com'):
        client = TestClient(app)
        self.addCleanup(client.close)
        response = client.post('/api/auth/register', json={
            'name': 'Test Reader', 'email': email, 'password': 'LibraryTest123!',
        })
        self.assertEqual(response.status_code, 201, response.text)
        return client

    def place(self, client):
        response = client.post(self.path_prefix, json={'ISBN': self.isbn})
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def test_place_hold_persists_without_creating_a_loan(self):
        reader = self.reader()
        before = self.client.get('/api/books').json()
        hold = self.place(reader)
        self.assertEqual(hold['ISBN'], self.isbn)
        self.assertEqual(hold['status'], 'WAITING')
        self.assertEqual(hold['queue_position'], 1)
        self.assertEqual(reader.get(self.path_prefix).json(), [hold])
        self.assertEqual(reader.get('/api/readers/me/loans').json(), [])
        self.assertEqual(self.client.get('/api/books').json(), before)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM reserve').fetchone()[0], 1)
            self.assertEqual(db.execute('SELECT COUNT(*) FROM book_holds').fetchone()[0], 1)

    def test_available_books_and_unknown_titles_are_rejected(self):
        reader = self.reader()
        with test_database(self.path) as db:
            db.execute("UPDATE reserve SET return_date='2020-01-10'")
        response = reader.post(self.path_prefix, json={'ISBN': self.isbn})
        self.assertEqual(response.status_code, 409, response.text)
        self.assertIn('Copies are available', response.json()['detail'])
        self.assertEqual(reader.post(self.path_prefix, json={'ISBN': '9780000000000'}).status_code, 404)
        self.assertEqual(reader.get(self.path_prefix).json(), [])

    def test_duplicate_hold_is_rejected_by_checks_and_unique_constraint(self):
        reader = self.reader()
        hold = self.place(reader)
        self.assertEqual(reader.post(self.path_prefix, json={'ISBN': self.isbn}).status_code, 409)
        # Exercise the DB protection even if another request wins after a check.
        with patch('services.hold_service.sql.FIND_ACTIVE_HOLD', 'SELECT hold_id FROM book_holds WHERE reader_id = %s AND ISBN = %s AND 1 = 0'):
            self.assertEqual(reader.post(self.path_prefix, json={'ISBN': self.isbn}).status_code, 409)
        self.assertEqual(reader.get(self.path_prefix).json(), [hold])

    def test_queue_positions_follow_order_and_cancellation(self):
        first, second = self.reader('first@example.com'), self.reader('second@example.com')
        hold1, hold2 = self.place(first), self.place(second)
        self.assertEqual(hold1['queue_position'], 1)
        self.assertEqual(hold2['queue_position'], 2)
        self.assertEqual(len(second.get(self.path_prefix).json()), 1)
        self.assertEqual(second.delete(f"{self.path_prefix}/{hold1['hold_id']}").status_code, 404)
        self.assertEqual(first.delete(f"{self.path_prefix}/{hold1['hold_id']}").status_code, 204)
        self.assertEqual(first.get(self.path_prefix).json(), [])
        self.assertEqual(second.get(self.path_prefix).json()[0]['queue_position'], 1)
        self.assertEqual(self.place(first)['queue_position'], 2)
        # Repeating cancellation must not cancel the newer hold.
        self.assertEqual(first.delete(f"{self.path_prefix}/{hold1['hold_id']}").status_code, 204)
        self.assertEqual(len(first.get(self.path_prefix).json()), 1)

    def test_authentication_and_input_validation(self):
        for method, suffix, body in (('GET', '', None), ('POST', '', {'ISBN': self.isbn}), ('DELETE', '/1', None)):
            self.assertEqual(self.client.request(method, self.path_prefix + suffix, json=body).status_code, 401)
        self.login()
        self.assertEqual(self.client.get(self.path_prefix).status_code, 401)
        reader = self.reader()
        for body in ({}, {'ISBN': 'abcdefghijklm'}, {'ISBN': self.isbn, 'reader_id': 10}, {'ISBN': self.isbn, 'status': 'WAITING'}):
            self.assertEqual(reader.post(self.path_prefix, json=body).status_code, 422)
        self.assertEqual(reader.delete(self.path_prefix + '/0').status_code, 422)
        self.assertEqual(reader.delete(self.path_prefix + '/999').status_code, 404)

    def test_hold_survives_logout_and_login(self):
        reader = self.reader()
        hold = self.place(reader)
        reader.post('/api/auth/logout')
        self.assertEqual(reader.get(self.path_prefix).status_code, 401)
        reader.post('/api/auth/login', json={'email': 'reader@example.com', 'password': 'LibraryTest123!'})
        self.assertEqual(reader.get(self.path_prefix).json(), [hold])

    def test_hold_history_is_opt_in_and_reader_scoped(self):
        reader, other = self.reader('history@example.com'), self.reader('other@example.com')
        cancelled = self.place(reader)
        self.place(other)
        reader.delete(f"{self.path_prefix}/{cancelled['hold_id']}")
        fulfilled = self.place(reader)
        with test_database(self.path) as db:
            db.execute("UPDATE book_holds SET status = 'FULFILLED' WHERE hold_id = ?",
                       (fulfilled['hold_id'],))
        # A stale cancel action must not overwrite a fulfilled hold.
        self.assertEqual(reader.delete(f"{self.path_prefix}/{fulfilled['hold_id']}").status_code, 204)
        waiting = self.place(reader)
        self.assertEqual(reader.get(self.path_prefix).json(), [waiting])
        history = reader.get(self.path_prefix + '?include_history=true')
        self.assertEqual(history.status_code, 200, history.text)
        records = history.json()
        self.assertEqual([h['hold_id'] for h in records],
                         [waiting['hold_id'], fulfilled['hold_id'], cancelled['hold_id']])
        self.assertEqual([h['status'] for h in records], ['WAITING', 'FULFILLED', 'CANCELLED'])
        self.assertEqual([h['queue_position'] for h in records], [2, None, None])
        self.assertTrue(all(h['author'] == 'Jane Austen' for h in records))
        self.assertEqual(self.client.get(self.path_prefix + '?include_history=true').status_code, 401)

    def test_failed_commit_rolls_back_placement_and_cancellation(self):
        reader = self.reader()
        class FailingConnection(test_librarian.LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)
        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            self.assertEqual(reader.post(self.path_prefix, json={'ISBN': self.isbn}).status_code, 503)
        self.assertEqual(reader.get(self.path_prefix).json(), [])
        hold = self.place(reader)
        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            self.assertEqual(reader.delete(f"{self.path_prefix}/{hold['hold_id']}").status_code, 503)
        self.assertEqual(reader.get(self.path_prefix).json(), [hold])

    def test_reference_race_does_not_save_hold(self):
        reader = self.reader()
        original = Cursor.execute
        def fail_insert(cursor, statement, params=()):
            if statement.startswith('INSERT INTO book_holds'):
                raise IntegrityError('Reference changed', errno=1452)
            return original(cursor, statement, params)
        with patch.object(Cursor, 'execute', fail_insert):
            self.assertEqual(reader.post(self.path_prefix, json={'ISBN': self.isbn}).status_code, 409)
        self.assertEqual(reader.get(self.path_prefix).json(), [])

    def test_holds_prevent_deleting_their_title_even_after_cancellation(self):
        reader = self.reader()
        hold = self.place(reader)
        reader.delete(f"{self.path_prefix}/{hold['hold_id']}")
        with test_database(self.path) as db:
            db.execute('DELETE FROM reserve')
            db.execute('DELETE FROM book_copies')
        self.login()
        self.assertEqual(self.client.delete('/api/librarian/books/' + self.isbn).status_code, 409)

    def test_startup_reuses_existing_hold_table(self):
        reader = self.reader()
        hold = self.place(reader)
        initialize_holds()
        self.assertEqual(reader.get(self.path_prefix).json(), [hold])

    def test_startup_creates_only_a_missing_table(self):
        check_connection, check_cursor = MagicMock(), MagicMock()
        check_cursor.execute.side_effect = OperationalError('Missing table', errno=1146)
        create_connection, create_cursor = MagicMock(), MagicMock()
        check_context, create_context = MagicMock(), MagicMock()
        check_context.__enter__.return_value = check_connection, check_cursor
        create_context.__enter__.return_value = create_connection, create_cursor
        with patch('services.hold_service.database', side_effect=[check_context, create_context]):
            initialize_holds()
        self.assertIn('CREATE TABLE IF NOT EXISTS book_holds', create_cursor.execute.call_args.args[0])
        create_connection.commit.assert_called_once()
        check_cursor.execute.side_effect = OperationalError('Cannot connect', errno=2003)
        with patch('services.hold_service.database', return_value=check_context) as connection:
            with self.assertRaises(OperationalError):
                initialize_holds()
            self.assertEqual(connection.call_count, 1)
