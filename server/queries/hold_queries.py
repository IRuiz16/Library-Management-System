CHECK_TABLE = 'SELECT 1 FROM book_holds LIMIT 0'
LOCK_BOOK = 'SELECT ISBN FROM books WHERE ISBN = %s FOR UPDATE'
FIND_ACTIVE_HOLD = "SELECT hold_id FROM book_holds WHERE reader_id = %s AND ISBN = %s AND status = 'WAITING'"
AVAILABLE_COPY = """
    SELECT c.copy_id FROM book_copies c
    WHERE c.ISBN = %s AND c.copy_condition <> 'REPAIR'
      AND NOT EXISTS (
          SELECT 1 FROM reserve r WHERE r.copy_id = c.copy_id AND r.return_date IS NULL
      )
    LIMIT 1 FOR UPDATE
"""
INSERT_HOLD = 'INSERT INTO book_holds (reader_id, ISBN) VALUES (%s, %s)'
HOLD_FIELDS = """
    SELECT h.hold_id, h.ISBN, b.title, a.name AS author, h.status, h.created_at,
           CASE WHEN h.status = 'WAITING' THEN (SELECT COUNT(*) FROM book_holds q
            WHERE q.ISBN = h.ISBN AND q.status = 'WAITING' AND q.hold_id <= h.hold_id
           ) ELSE NULL END AS queue_position
    FROM book_holds h JOIN books b ON b.ISBN = h.ISBN
    LEFT JOIN authors a ON a.auth_id = b.auth_id
"""
LIST_HOLDS = HOLD_FIELDS + " WHERE h.reader_id = %s AND h.status = 'WAITING' ORDER BY h.hold_id"
LIST_HOLD_HISTORY = HOLD_FIELDS + ' WHERE h.reader_id = %s ORDER BY h.hold_id DESC'
GET_HOLD = HOLD_FIELDS + ' WHERE h.hold_id = %s AND h.reader_id = %s'
CANCEL_HOLD = "UPDATE book_holds SET status = 'CANCELLED' WHERE hold_id = %s AND reader_id = %s AND status = 'WAITING'"
