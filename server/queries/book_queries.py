"""Catalog fields and availability shared by browsing and searching."""

BOOK_FIELDS = """
    SELECT b.ISBN, b.title, b.auth_id, a.name AS author, b.genre,
           COALESCE(b.summary, '') AS summary,
           b.publisher_id, p.name AS publisher, b.publication_year,
           COALESCE(stock.total_copies, 0) AS total_copies,
           COALESCE(stock.available_copies, 0) AS available_copies
    FROM books b
    JOIN authors a ON a.auth_id = b.auth_id
    JOIN publisher p ON p.publisher_id = b.publisher_id
    LEFT JOIN (
        SELECT c.ISBN, COUNT(*) AS total_copies,
               SUM(CASE WHEN c.copy_condition <> 'REPAIR' AND NOT EXISTS (
                   SELECT 1 FROM reserve r
                   WHERE r.copy_id = c.copy_id AND r.return_date IS NULL
               ) THEN 1 ELSE 0 END) AS available_copies
        FROM book_copies c
        GROUP BY c.ISBN
    ) stock ON stock.ISBN = b.ISBN
"""

CATALOG_BOOKS = BOOK_FIELDS + ' ORDER BY b.title, b.ISBN'

BOOK_BY_ISBN = BOOK_FIELDS + ' WHERE b.ISBN = %s'

# Assignments are constructed only from the service's fixed field allowlist.
UPDATE_BOOK = 'UPDATE books SET {assignments} WHERE ISBN = %s'

CHECK_BOOK_REFERENCES = """
    SELECT 1 FROM book_copies WHERE ISBN = %s
    UNION ALL
    SELECT 1 FROM reserve WHERE ISBN = %s
    UNION ALL
    SELECT 1 FROM reports WHERE ISBN = %s
    UNION ALL
    SELECT 1 FROM book_holds WHERE ISBN = %s
    LIMIT 1
"""

DELETE_BOOK = 'DELETE FROM books WHERE ISBN = %s'

LIST_AUTHORS = 'SELECT auth_id, name FROM authors ORDER BY name, auth_id'
LIST_PUBLISHERS = 'SELECT publisher_id, name FROM publisher ORDER BY name, publisher_id'

SEARCH_BOOKS = BOOK_FIELDS + """
    WHERE b.ISBN = %s OR a.name LIKE %s ESCAPE '!' OR b.title LIKE %s ESCAPE '!'
    ORDER BY b.title, b.ISBN
"""

CHECK_BOOK_EXISTS = """
        SELECT 1
        FROM books
        WHERE ISBN = %s
    """

CHECK_AUTHOR_EXISTS = """
        SELECT 1
        FROM authors
        WHERE auth_id = %s
    """

CHECK_PUBLISHER_EXISTS = """
        SELECT 1
        FROM publisher
        WHERE publisher_id = %s
    """

ADD_BOOK = INSERT_BOOK = """
    INSERT INTO books (
        ISBN,
        auth_id,
        title,
        genre,
        summary,
        publisher_id,
        publication_year
    )
    VALUES (%s, %s, %s, %s, %s, %s, %s)
"""
