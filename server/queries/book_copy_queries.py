COPY_FIELDS = """
    SELECT c.copy_id, c.ISBN, c.shelf_location, c.copy_condition,
           CASE WHEN c.copy_condition <> 'REPAIR' AND NOT EXISTS (
               SELECT 1 FROM reserve r WHERE r.copy_id = c.copy_id AND r.return_date IS NULL
           ) THEN 1 ELSE 0 END AS available,
           CASE WHEN EXISTS (SELECT 1 FROM reserve r WHERE r.copy_id = c.copy_id)
               THEN 1 ELSE 0 END AS has_loans
    FROM book_copies c
"""
LIST_COPIES = COPY_FIELDS + ' WHERE c.ISBN = %s ORDER BY c.copy_id'
GET_COPY = COPY_FIELDS + ' WHERE c.ISBN = %s AND c.copy_id = %s'
ADD_COPY = 'INSERT INTO book_copies (ISBN, shelf_location, copy_condition) VALUES (%s, %s, %s)'
UPDATE_COPY = 'UPDATE book_copies SET {assignments} WHERE ISBN = %s AND copy_id = %s'
DELETE_COPY = 'DELETE FROM book_copies WHERE ISBN = %s AND copy_id = %s'
