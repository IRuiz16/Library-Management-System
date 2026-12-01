
from config.db import connect_db

def run_query(query, params=(), fetch_one=False):
    conn = connect_db()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(query, params)
        return cursor.fetchone() if fetch_one else cursor.fetchall()
    finally:
        cursor.close()
        conn.close()

def get_dashboard_stats():
    query = """
        SELECT
            (SELECT COUNT(*) FROM books) AS totalBooks,
            (SELECT COUNT(*) FROM reserve
             WHERE return_date IS NULL) AS activeLoans,
            (SELECT COUNT(*) FROM reserve
             WHERE return_date IS NULL
             AND due_date < CURDATE()) AS overdueLoans
    """
    return run_query(query, fetch_one=True)

def get_catalog():
    query = """
        SELECT
            b.ISBN,
            b.title,
            a.name AS author,
            b.genre,
            COALESCE(ba.available_copies, 0) AS copiesAvailable,
            COALESCE(ba.total_copies, 0) AS copiesTotal
        FROM books b
        LEFT JOIN authors a ON b.auth_id = a.auth_id
        LEFT JOIN book_availability ba ON b.ISBN = ba.ISBN
        ORDER BY b.title
    """
    return run_query(query)

def search_catalog(search):
    query = """
        SELECT
            b.ISBN,
            b.title,
            a.name AS author,
            b.genre,
            COALESCE(ba.available_copies, 0) AS copiesAvailable,
            COALESCE(ba.total_copies, 0) AS copiesTotal
        FROM books b
        LEFT JOIN authors a ON b.auth_id = a.auth_id
        LEFT JOIN book_availability ba ON b.ISBN = ba.ISBN
        WHERE b.title LIKE %s
           OR a.name LIKE %s
           OR b.ISBN LIKE %s
           OR b.genre LIKE %s
        ORDER BY b.title
    """
    value = f"%{search}%"
    return run_query(query, (value, value, value, value))

def get_all_loans():
    query = """
        SELECT
            r.reserve_id,
            r.ISBN,
            b.title,
            a.name AS author,
            rd.name AS readerName,
            r.reader_id AS readerId,
            r.reserve_date,
            r.due_date,
            r.return_date,
            r.copy_id,
            s.name AS staffName
        FROM reserve r
        JOIN books b ON r.ISBN = b.ISBN
        LEFT JOIN authors a ON b.auth_id = a.auth_id
        JOIN readers rd ON r.reader_id = rd.reader_id
        LEFT JOIN staff s ON r.staff_id = s.staff_id
        ORDER BY r.reserve_date DESC
    """
    return run_query(query)

def search_loans(search):
    query = """
        SELECT
            r.reserve_id,
            r.ISBN,
            b.title,
            a.name AS author,
            rd.name AS readerName,
            r.reader_id AS readerId,
            r.reserve_date,
            r.due_date,
            r.return_date,
            r.copy_id,
            s.name AS staffName
        FROM reserve r
        JOIN books b ON r.ISBN = b.ISBN
        LEFT JOIN authors a ON b.auth_id = a.auth_id
        JOIN readers rd ON r.reader_id = rd.reader_id
        LEFT JOIN staff s ON r.staff_id = s.staff_id
        WHERE b.title LIKE %s
           OR a.name LIKE %s
           OR rd.name LIKE %s
           OR r.ISBN LIKE %s
           OR CAST(r.reader_id AS CHAR) LIKE %s
        ORDER BY r.reserve_date DESC
    """
    value = f"%{search}%"
    return run_query(query, (value, value, value, value, value))

def get_librarian_members():
    query = """
        SELECT
            rd.reader_id,
            rd.name,
            rd.email,
            rd.phone_no,
            rd.address,
            COUNT(
                CASE WHEN r.return_date IS NULL THEN 1 END
            ) AS activeLoans
        FROM readers rd
        LEFT JOIN reserve r ON rd.reader_id = r.reader_id
        GROUP BY
            rd.reader_id, rd.name, rd.email,
            rd.phone_no, rd.address
        ORDER BY rd.name
    """
    return run_query(query)

def search_members(search):
    query = """
        SELECT
            rd.reader_id,
            rd.name,
            rd.email,
            rd.phone_no,
            rd.address,
            COUNT(
                CASE WHEN r.return_date IS NULL THEN 1 END
            ) AS activeLoans
        FROM readers rd
        LEFT JOIN reserve r ON rd.reader_id = r.reader_id
        WHERE rd.name LIKE %s
           OR rd.email LIKE %s
           OR CAST(rd.reader_id AS CHAR) LIKE %s
        GROUP BY
            rd.reader_id, rd.name, rd.email,
            rd.phone_no, rd.address
        ORDER BY rd.name
    """
    value = f"%{search}%"
    return run_query(query, (value, value, value))

def get_overdue_loans():
    query = """
        SELECT
            reserve_id,
            reader_name,
            title,
            copy_id,
            reserve_date,
            due_date,
            days_overdue
        FROM overdue_loans
        ORDER BY days_overdue DESC
    """
    return run_query(query)

def get_most_borrowed_books():
    query = """
        SELECT
            b.ISBN,
            b.title,
            COUNT(r.reserve_id) AS borrow_count
        FROM books b
        JOIN reserve r ON b.ISBN = r.ISBN
        GROUP BY b.ISBN, b.title
        ORDER BY borrow_count DESC
        LIMIT 10
    """
    return run_query(query)

def get_popular_genres():
    query = """
        SELECT
            b.genre,
            COUNT(r.reserve_id) AS borrow_count
        FROM books b
        JOIN reserve r ON b.ISBN = r.ISBN
        GROUP BY b.genre
        ORDER BY borrow_count DESC
    """
    return run_query(query)

def get_reader_borrowing_report():
    query = """
        SELECT
            rd.reader_id,
            rd.name,
            COUNT(r.reserve_id) AS total_borrowed
        FROM readers rd
        LEFT JOIN reserve r ON rd.reader_id = r.reader_id
        GROUP BY rd.reader_id, rd.name
        ORDER BY total_borrowed DESC
    """
    return run_query(query)

def get_books_needing_inspection():
    query = """
        SELECT
            bc.copy_id,
            bc.ISBN,
            b.title,
            bc.shelf_location,
            bc.copy_condition
        FROM book_copies bc
        JOIN books b ON bc.ISBN = b.ISBN
        WHERE bc.copy_condition = 'REPAIR'
        ORDER BY b.title
    """
    return run_query(query)

def get_all_staff():
    query = """
        SELECT
            s.staff_id,
            s.login_id,
            s.name,
            s.email
        FROM staff s
        ORDER BY s.name
    """
    return run_query(query)

def create_staff(name, email, password):
    conn = connect_db()
    cursor = conn.cursor(dictionary=True)

    try:
        # Check if email already exists
        cursor.execute(
            "SELECT staff_id FROM staff WHERE email = %s",
            (email,)
        )

        if cursor.fetchone():
            raise ValueError("A staff account with this email already exists.")

        # Create authentication account
        cursor.execute(
            """
            INSERT INTO authentication (password)
            VALUES (SHA2(%s, 256))
            """,
            (password,)
        )

        login_id = cursor.lastrowid

        # Create staff record
        cursor.execute(
            """
            INSERT INTO staff (login_id, name, email)
            VALUES (%s, %s, %s)
            """,
            (login_id, name, email)
        )

        conn.commit()

        return {
            "message": "Staff member created successfully",
            "staff_id": cursor.lastrowid,
            "login_id": login_id,
            "name": name,
            "email": email
        }

    except Exception:
        conn.rollback()
        raise

    finally:
        cursor.close()
        conn.close()

def get_staff_audit():
    query = """
        SELECT
            s.staff_id,
            s.name,
            COUNT(DISTINCT r.reserve_id) AS loans_processed,
            COUNT(DISTINCT rp.report_no) AS reports_created
        FROM staff s
        LEFT JOIN reserve r ON s.staff_id = r.staff_id
        LEFT JOIN reports rp ON s.staff_id = rp.staff_id
        GROUP BY s.staff_id, s.name
        ORDER BY s.name
    """
    return run_query(query)

def authenticate_librarian(identifier, password):
    query = """
        SELECT
            s.staff_id,
            s.login_id,
            s.name,
            s.email
        FROM staff s
        JOIN authentication a ON s.login_id = a.login_id
        WHERE (s.email = %s OR CAST(s.login_id AS CHAR) = %s)
          AND a.password = SHA2(%s, 256)
    """

    return run_query(
        query,
        (identifier, identifier, password),
        fetch_one=True
    )