"""Fine math, return transactions, profile ownership, and hold eligibility."""
from datetime import date, datetime, timedelta
import unittest
from unittest.mock import patch

from mysql.connector import OperationalError

import test_circulation
import test_librarian
from test_auth import test_database
from services.fine_service import calculate_fine_cents


class FineCalculationTests(unittest.TestCase):
    def test_only_returned_days_after_due_date_count(self):
        for due, returned, cents in [
            ('2026-12-05', None, 0),
            ('2026-12-05', '2026-12-04', 0),
            ('2026-12-05', '2026-12-05', 0),
            ('2026-12-05', '2026-12-06', 25),
            ('2026-12-05', '2026-12-25', 500),
            ('2026-12-05', '2026-12-26', 525),
            (date(2024, 2, 28), datetime(2024, 3, 1), 50),
        ]:
            with self.subTest(due=due, returned=returned):
                self.assertEqual(calculate_fine_cents(due, returned), cents)


class FineWorkflowTests(unittest.TestCase):
    setUp = test_circulation.CirculationTests.setUp
    login = test_circulation.CirculationTests.login
    reader_with_hold = test_circulation.CirculationTests.reader_with_hold
    isbn = test_circulation.CirculationTests.isbn
    holds_path = test_circulation.CirculationTests.holds_path

    def assign_overdue_loan(self, reader_id, days):
        with test_database(self.path) as db:
            db.execute('UPDATE reserve SET reader_id = ?, due_date = ? WHERE reserve_id = 1',
                       (reader_id, (date.today() - timedelta(days=days)).isoformat()))

    def test_return_assesses_fine_once_and_profile_is_reader_scoped(self):
        reader, hold = self.reader_with_hold('fined@example.com')
        other, _ = self.reader_with_hold('other@example.com')
        self.assign_overdue_loan(hold['reader_id'], 3)
        self.assertEqual(reader.get('/api/readers/me').json()['fine_balance_cents'], 0)
        self.login()
        response = self.client.post('/api/librarian/loans/1/return')
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['fine_cents'], 75)
        self.assertEqual(response.json()['fine_balance_cents'], 75)
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 400)
        profile = reader.get('/api/readers/me').json()
        self.assertEqual(profile['fine_balance_cents'], 75)
        self.assertFalse(profile['hold_blocked'])
        self.assertEqual(other.get('/api/readers/me?reader_id=' + str(hold['reader_id'])).json()['fine_balance_cents'], 0)
        self.assertEqual(reader.get(self.holds_path).json()[0]['status'], 'WAITING')

    def test_below_five_dollars_allowed_but_exactly_five_blocks_new_holds(self):
        reader, hold = self.reader_with_hold('limit@example.com')
        self.assign_overdue_loan(hold['reader_id'], 19)
        self.login()
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').json()['fine_cents'], 475)
        with test_database(self.path) as db:
            for isbn in ['9780000000001', '9780000000002']:
                db.execute("INSERT INTO books VALUES (?, 'Unavailable book', 1, 'Fiction', '', 1, 2026)", (isbn,))
            db.execute("INSERT INTO book_copies VALUES (3, ?, 'A3', 'GOOD')", (self.isbn,))
            db.execute('INSERT INTO reserve VALUES (2, ?, ?, 3, 1, ?, ?, NULL)',
                       (hold['reader_id'], self.isbn, (date.today() - timedelta(days=15)).isoformat(),
                        (date.today() - timedelta(days=1)).isoformat()))
        self.assertFalse(reader.get('/api/readers/me').json()['hold_blocked'])
        self.assertEqual(reader.post(self.holds_path, json={'ISBN': '9780000000001'}).status_code, 201)
        self.assertEqual(self.client.post('/api/librarian/loans/2/return').json()['fine_cents'], 25)
        profile = reader.get('/api/readers/me').json()
        self.assertEqual(profile['fine_balance_cents'], 500)
        self.assertTrue(profile['hold_blocked'])
        response = reader.post(self.holds_path, json={'ISBN': '9780000000002'})
        self.assertEqual(response.status_code, 403, response.text)
        self.assertIn('$5.00', response.json()['detail'])
        self.assertEqual(len(reader.get(self.holds_path).json()), 2)
        self.assertEqual(reader.delete(f"{self.holds_path}/{hold['hold_id']}").status_code, 204)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM book_holds').fetchone()[0], 2)

    def test_failed_return_does_not_assess_a_fine(self):
        reader, hold = self.reader_with_hold('rollback@example.com')
        self.assign_overdue_loan(hold['reader_id'], 21)
        self.login()

        class FailingConnection(test_librarian.LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)

        with patch('services.librarian_service.connect_db', lambda: FailingConnection(self.path)):
            self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 503)
        profile = reader.get('/api/readers/me').json()
        self.assertEqual(profile['fine_balance_cents'], 0)
        self.assertFalse(profile['hold_blocked'])
        with test_database(self.path) as db:
            self.assertIsNone(db.execute('SELECT return_date FROM reserve WHERE reserve_id = 1').fetchone()[0])
