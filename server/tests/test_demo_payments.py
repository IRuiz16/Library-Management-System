"""Simulated payments apply only the displayed fine amount, without card data."""
from datetime import date, timedelta
import unittest
from unittest.mock import MagicMock, patch
from uuid import uuid4

from mysql.connector import OperationalError

import test_fines
import test_librarian
from test_auth import test_database
from services.fine_service import initialize_fine_payments


class DemoPaymentTests(unittest.TestCase):
    setUp = test_fines.FineWorkflowTests.setUp
    login = test_fines.FineWorkflowTests.login
    reader_with_hold = test_fines.FineWorkflowTests.reader_with_hold
    assign_overdue_loan = test_fines.FineWorkflowTests.assign_overdue_loan
    isbn = test_fines.FineWorkflowTests.isbn
    holds_path = test_fines.FineWorkflowTests.holds_path
    payment_path = '/api/readers/me/fines/demo-payment'

    def fined_reader(self):
        reader, hold = self.reader_with_hold('payment@example.com')
        self.assign_overdue_loan(hold['reader_id'], 21)
        self.login()
        self.assertEqual(self.client.post('/api/librarian/loans/1/return').status_code, 200)
        return reader, hold

    def payment(self, reader, cents=525, payment_id=None):
        return reader.post(self.payment_path, json={
            'amount_cents': cents, 'payment_id': payment_id or str(uuid4()),
        })

    def test_payment_survives_refresh_restores_holds_and_is_safe_to_retry(self):
        reader, hold = self.fined_reader()
        payment_id = str(uuid4())
        response = self.payment(reader, payment_id=payment_id)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()['paid_cents'], 525)
        self.assertTrue(response.json()['demo'])
        self.assertEqual(response.json()['fine_balance_cents'], 0)
        self.assertFalse(response.json()['hold_blocked'])
        self.assertEqual(reader.get('/api/readers/me').json()['fine_balance_cents'], 0)
        retry = self.payment(reader, payment_id=payment_id)
        self.assertEqual(retry.status_code, 200, retry.text)
        self.assertEqual(self.payment(reader).status_code, 409)
        self.assertEqual(self.payment(reader, 25, payment_id).status_code, 409)
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT SUM(amount_cents), COUNT(*) FROM demo_fine_payments').fetchone(), (525, 1))
            db.execute("INSERT INTO books VALUES ('9780000000001', 'New hold', 1, 'Fiction', '', 1, 2026)")
        self.assertEqual(reader.post(self.holds_path, json={'ISBN': '9780000000001'}).status_code, 201)
        # A later returned book creates a fresh balance, unaffected by retrying the old payment.
        with test_database(self.path) as db:
            db.execute("INSERT INTO book_copies VALUES (3, ?, 'A3', 'GOOD')", (self.isbn,))
            db.execute('INSERT INTO reserve VALUES (2, ?, ?, 3, 1, ?, ?, NULL)',
                       (hold['reader_id'], self.isbn, (date.today() - timedelta(days=15)).isoformat(),
                        (date.today() - timedelta(days=1)).isoformat()))
        self.assertEqual(self.client.post('/api/librarian/loans/2/return').json()['fine_balance_cents'], 25)
        self.assertEqual(self.payment(reader, payment_id=payment_id).json()['fine_balance_cents'], 25)
        self.assertEqual(self.payment(reader, 25).json()['fine_balance_cents'], 0)

    def test_amount_validation_ownership_and_card_details_rejected(self):
        other, _ = self.reader_with_hold('other@example.com')
        reader, _ = self.fined_reader()
        for amount in [500, 550]:
            self.assertEqual(self.payment(reader, amount).status_code, 409)
        for amount in [0, -1, True, '525', 525.5]:
            self.assertEqual(self.payment(reader, amount).status_code, 422)
        body = {'amount_cents': 525, 'payment_id': str(uuid4())}
        for field in ['reader_id', 'card_number', 'cvv', 'billing_address']:
            self.assertEqual(reader.post(self.payment_path, json={**body, field: 'not accepted'}).status_code, 422)
        self.assertEqual(self.client.post(self.payment_path, json=body).status_code, 401)
        self.assertEqual(self.payment(other).status_code, 409)
        self.assertEqual(reader.get('/api/readers/me').json()['fine_balance_cents'], 525)

    def test_failed_payment_rolls_back_credit_and_can_be_retried(self):
        reader, _ = self.fined_reader()
        payment_id = str(uuid4())

        class FailingConnection(test_librarian.LibraryConnection):
            def commit(self):
                raise OperationalError('Commit failed', errno=2003)

        with patch('config.db.connect_db', lambda: FailingConnection(self.path)):
            self.assertEqual(self.payment(reader, payment_id=payment_id).status_code, 503)
        self.assertEqual(reader.get('/api/readers/me').json()['fine_balance_cents'], 525)
        self.assertEqual(self.payment(reader, payment_id=payment_id).json()['fine_balance_cents'], 0)

    def test_startup_reuses_existing_payment_table(self):
        initialize_fine_payments()
        with test_database(self.path) as db:
            self.assertEqual(db.execute('SELECT COUNT(*) FROM demo_fine_payments').fetchone()[0], 0)

    def test_startup_creates_only_a_missing_payment_table(self):
        check_context, create_context = MagicMock(), MagicMock()
        check_connection, check_cursor = MagicMock(), MagicMock()
        create_connection, create_cursor = MagicMock(), MagicMock()
        check_context.__enter__.return_value = check_connection, check_cursor
        create_context.__enter__.return_value = create_connection, create_cursor
        check_cursor.execute.side_effect = OperationalError('Missing table', errno=1146)
        with patch('services.fine_service.database', side_effect=[check_context, create_context]):
            initialize_fine_payments()
        self.assertIn('CREATE TABLE IF NOT EXISTS demo_fine_payments', create_cursor.execute.call_args.args[0])
        create_connection.commit.assert_called_once()
        check_cursor.execute.side_effect = OperationalError('Cannot connect', errno=2003)
        with patch('services.fine_service.database', return_value=check_context):
            with self.assertRaises(OperationalError):
                initialize_fine_payments()
