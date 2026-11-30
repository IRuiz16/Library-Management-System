"""Catalog fields and availability shared by browsing and searching."""

BOOK_FIELDS = """
    SELECT b.ISBN, b.title, a.name AS author, b.genre,
           COALESCE(b.summary, '') AS summary,
           p.name AS publisher, b.publication_year,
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

SEARCH_BOOKS = BOOK_FIELDS + """
    WHERE b.ISBN = %s OR a.name LIKE %s ESCAPE '!' OR b.title LIKE %s ESCAPE '!'
    ORDER BY b.title, b.ISBN
"""
