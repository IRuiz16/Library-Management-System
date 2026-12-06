"""Returned loan dates are the durable source for assessed fines."""
RETURNED_LOANS = '''
    SELECT due_date, return_date FROM reserve
    WHERE reader_id = %s AND return_date IS NOT NULL
'''
LOCK_READER = 'SELECT reader_id FROM readers WHERE reader_id = %s FOR UPDATE'
CHECK_PAYMENTS = 'SELECT 1 FROM demo_fine_payments LIMIT 0'
PAID_TOTAL = 'SELECT COALESCE(SUM(amount_cents), 0) AS paid_cents FROM demo_fine_payments WHERE reader_id = %s'
FIND_PAYMENT = 'SELECT amount_cents FROM demo_fine_payments WHERE reader_id = %s AND payment_id = %s'
INSERT_PAYMENT = 'INSERT INTO demo_fine_payments (reader_id, payment_id, amount_cents) VALUES (%s, %s, %s)'
