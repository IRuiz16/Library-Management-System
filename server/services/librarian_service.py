
from config.db import connect_db
from queries import fine_queries
from services.fine_service import calculate_fine_cents, reader_fines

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
    name = name.strip()
    email = email.strip().lower()

    if not name:
        raise ValueError("Enter the staff member's full name.")
    if not email:
        raise ValueError("Enter a staff email address.")
    if len(password) < 8:
        raise ValueError("Password must be at least 8 characters long.")

    conn = connect_db()
    cursor = conn.cursor(dictionary=True)

    try:
        cursor.execute(
            "SELECT staff_id FROM staff WHERE LOWER(email) = %s",
            (email,)
        )
        if cursor.fetchone():
            raise ValueError("A staff account with this email already exists.")

        cursor.execute(
            """
            INSERT INTO authentication (password)
            VALUES (SHA2(%s, 256))
            """,
            (password,)
        )
        login_id = cursor.lastrowid

        cursor.execute(
            """
            INSERT INTO staff (login_id, name, email)
            VALUES (%s, %s, %s)
            """,
            (login_id, name, email)
        )
        staff_id = cursor.lastrowid
        conn.commit()

        return {
            "message": "Staff member created successfully.",
            "staff_id": staff_id,
            "login_id": login_id,
            "name": name,
            "email": email,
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
    identifier = str(identifier).strip()

    if identifier.isdigit():
        query = """
            SELECT s.staff_id, s.login_id, s.name
            FROM staff s
            JOIN authentication a ON s.login_id = a.login_id
            WHERE s.login_id = %s
              AND a.password = SHA2(%s, 256)
        """
        params = (int(identifier), password)
    else:
        query = """
            SELECT s.staff_id, s.login_id, s.name
            FROM staff s
            JOIN authentication a ON s.login_id = a.login_id
            WHERE LOWER(s.email) = LOWER(%s)
              AND a.password = SHA2(%s, 256)
        """
        params = (identifier, password)

    return run_query(query, params, fetch_one=True)


def get_available_copies(ISBN):
    query = """
        SELECT
            bc.copy_id,
            bc.ISBN,
            bc.shelf_location,
            bc.copy_condition
        FROM book_copies bc
        WHERE bc.ISBN = %s
          AND bc.copy_condition != 'REPAIR'
          AND NOT EXISTS (
              SELECT 1
              FROM reserve r
              WHERE r.copy_id = bc.copy_id
                AND r.return_date IS NULL
          )
        ORDER BY bc.copy_id
    """
    return run_query(query, (ISBN,))


def checkout_book(reader_id, copy_id, staff_id):
    conn = connect_db()
    cursor = conn.cursor(dictionary=True)

    try:
        # Verify the reader exists
        cursor.execute(
            "SELECT reader_id FROM readers WHERE reader_id = %s",
            (reader_id,)
        )

        if not cursor.fetchone():
            raise ValueError("Reader not found.")

        # Lock the copy while checking it out
        cursor.execute(
            """
            SELECT copy_id, ISBN, copy_condition
            FROM book_copies
            WHERE copy_id = %s
            FOR UPDATE
            """,
            (copy_id,)
        )

        copy = cursor.fetchone()

        if not copy:
            raise ValueError("Book copy not found.")

        if copy["copy_condition"] == "REPAIR":
            raise ValueError("This book copy is under repair.")

        # Check whether this copy is already checked out
        cursor.execute(
            """
            SELECT reserve_id
            FROM reserve
            WHERE copy_id = %s
              AND return_date IS NULL
            """,
            (copy_id,)
        )

        if cursor.fetchone():
            raise ValueError("This book copy is already checked out.")

        # Create the loan with a 14-day due date
        cursor.execute(
            """
            INSERT INTO reserve (
                reader_id,
                ISBN,
                copy_id,
                staff_id,
                reserve_date,
                due_date
            )
            VALUES (
                %s, %s, %s, %s,
                CURDATE(),
                DATE_ADD(CURDATE(), INTERVAL 14 DAY)
            )
            """,
            (reader_id, copy["ISBN"], copy_id, staff_id)
        )

        reserve_id = cursor.lastrowid

        # Mark this reader's matching hold as fulfilled
        cursor.execute(
            """
            UPDATE book_holds
            SET status = 'FULFILLED'
            WHERE reader_id = %s
              AND ISBN = %s
              AND status = 'WAITING'
            """,
            (reader_id, copy["ISBN"])
        )

        conn.commit()

        return {
            "message": "Book checked out successfully.",
            "reserve_id": reserve_id,
            "reader_id": reader_id,
            "copy_id": copy_id,
            "reserve_date": "Today",
            "due_date": "14 days from today"
        }

    except Exception:
        conn.rollback()
        raise

    finally:
        cursor.close()
        conn.close()


def return_book(reserve_id):
    conn = connect_db()
    cursor = conn.cursor(dictionary=True)

    try:
        # Find and lock the active loan
        cursor.execute(
            """
            SELECT reserve_id, reader_id, copy_id, due_date, CURDATE() AS returned_on
            FROM reserve
            WHERE reserve_id = %s
              AND return_date IS NULL
            FOR UPDATE
            """,
            (reserve_id,)
        )

        loan = cursor.fetchone()

        if not loan:
            raise ValueError(
                "Active loan not found. The book may already be returned."
            )

        # Mark the book as returned
        cursor.execute(fine_queries.LOCK_READER, (loan['reader_id'],))
        cursor.fetchone()
        cursor.execute(
            """
            UPDATE reserve
            SET return_date = %s
            WHERE reserve_id = %s
            """,
            (loan['returned_on'], reserve_id)
        )

        fine = calculate_fine_cents(loan['due_date'], loan['returned_on'])
        balance = reader_fines(loan['reader_id'], cursor)['fine_balance_cents']
        conn.commit()

        return {
            "message": "Book returned successfully.",
            "reserve_id": reserve_id,
            "reader_id": loan["reader_id"],
            "copy_id": loan["copy_id"],
            "fine_cents": fine,
            "fine_balance_cents": balance,
        }

    except Exception:
        conn.rollback()
        raise

    finally:
        cursor.close()
        conn.close()


def search_active_holds(search=""):
    query = """
        SELECT
            h.hold_id,
            h.reader_id,
            rd.name AS readerName,
            rd.email AS readerEmail,
            h.ISBN,
            b.title,
            h.created_at,
            h.status
        FROM book_holds h
        JOIN readers rd ON h.reader_id = rd.reader_id
        JOIN books b ON h.ISBN = b.ISBN
        WHERE h.status = 'WAITING'
          AND (
              b.title LIKE %s
              OR rd.name LIKE %s
              OR rd.email LIKE %s
              OR h.ISBN LIKE %s
              OR CAST(h.reader_id AS CHAR) LIKE %s
          )
        ORDER BY h.created_at ASC, h.hold_id ASC
    """

    value = f"%{search}%"
    return run_query(query, (value, value, value, value, value))
