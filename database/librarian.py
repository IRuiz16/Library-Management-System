
import os
import sys
import mysql.connector

def require_env(name):
    """Get database credentials from environment variables."""
    value = os.environ.get(name)
    if not value:
        sys.exit(f"Missing environment variable {name}.")
    return value

def connect(autocommit=False):
    """Connect to the LibraryDB database."""
    conn = mysql.connector.connect(
        host=os.environ.get("DB_HOST", "localhost"),
        port=int(os.environ.get("DB_PORT", "3306")),
        user=require_env("DB_USER"),
        password=require_env("DB_PASSWORD"),
        database="LibraryDB"
    )
    conn.autocommit = autocommit
    return conn

def search_readers(conn, search_term="", exact_id=None):
    """Search readers by name, email, or exact reader ID."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT reader_id, name, email, phone_no, address
        FROM readers
        WHERE name LIKE CONCAT('%', %s, '%')
           OR email LIKE CONCAT('%', %s, '%')
           OR reader_id = %s
        ORDER BY name ASC
    """

    cursor.execute(query, (search_term, search_term, exact_id))
    results = cursor.fetchall()
    cursor.close()

    return results

def get_most_borrowed_books(conn):
    """Return the top 10 most borrowed books."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            b.ISBN,
            b.title,
            a.name AS author_name,
            b.genre,
            COUNT(r.reserve_id) AS total_borrowed
        FROM books b
        JOIN authors a ON b.auth_id = a.auth_id
        LEFT JOIN reserve r ON b.ISBN = r.ISBN
        GROUP BY b.ISBN, b.title, a.name, b.genre
        ORDER BY total_borrowed DESC
        LIMIT 10
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def get_popular_genres(conn):
    """Return genres ranked by total checkouts."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            b.genre,
            COUNT(r.reserve_id) AS total_checkouts
        FROM books b
        JOIN reserve r ON b.ISBN = r.ISBN
        GROUP BY b.genre
        ORDER BY total_checkouts DESC
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def get_current_loans(conn):
    """Return all books that have not been returned."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            r.reserve_id,
            rd.name AS reader_name,
            rd.phone_no,
            b.title,
            r.copy_id,
            r.reserve_date,
            r.due_date,
            s.name AS handled_by_staff
        FROM reserve r
        JOIN readers rd ON r.reader_id = rd.reader_id
        JOIN books b ON r.ISBN = b.ISBN
        LEFT JOIN staff s ON r.staff_id = s.staff_id
        WHERE r.return_date IS NULL
        ORDER BY r.due_date ASC
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def get_overdue_loans(conn):
    """Return all loans that are past their due date."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            r.reserve_id,
            rd.name AS reader_name,
            rd.email,
            b.title,
            r.copy_id,
            r.due_date,
            DATEDIFF(CURDATE(), r.due_date) AS days_overdue
        FROM reserve r
        JOIN readers rd ON r.reader_id = rd.reader_id
        JOIN books b ON r.ISBN = b.ISBN
        WHERE r.return_date IS NULL
          AND r.due_date < CURDATE()
        ORDER BY days_overdue DESC
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def get_reader_borrowing_report(conn):
    """Return total number of books borrowed by each reader."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            rd.reader_id,
            rd.name AS reader_name,
            COUNT(r.reserve_id) AS total_borrowed
        FROM readers rd
        LEFT JOIN reserve r ON rd.reader_id = r.reader_id
        GROUP BY rd.reader_id, rd.name
        ORDER BY total_borrowed DESC
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def get_books_needing_inspection(conn):
    """Return book copies that need inspection or have reports."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT DISTINCT
            bc.copy_id,
            b.ISBN,
            b.title,
            bc.shelf_location,
            bc.copy_condition,
            rep.issue AS reported_issue,
            rd.name AS reported_by_reader
        FROM book_copies bc
        JOIN books b ON bc.ISBN = b.ISBN
        LEFT JOIN reports rep ON rep.ISBN = b.ISBN
        LEFT JOIN readers rd ON rep.reader_id = rd.reader_id
        WHERE bc.copy_condition IN ('FAIR', 'REPAIR')
           OR rep.report_no IS NOT NULL
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def get_all_staff(conn):
    """Return all staff members and their login IDs."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            s.staff_id,
            s.name,
            a.login_id
        FROM staff s
        JOIN authentication a ON s.login_id = a.login_id
        ORDER BY s.staff_id ASC
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def register_librarian(conn, staff_name, password):
    """Register a librarian and create their login credentials."""
    cursor = conn.cursor()

    try:
        # Create login credentials
        cursor.execute(
            "INSERT INTO authentication (password) VALUES (SHA2(%s, 256))",
            (password,)
        )

        login_id = cursor.lastrowid

        # Create staff record linked to the new login
        cursor.execute(
            "INSERT INTO staff (name, login_id) VALUES (%s, %s)",
            (staff_name, login_id)
        )

        staff_id = cursor.lastrowid

        conn.commit()
        return staff_id
    
    except mysql.connector.Error:
        conn.rollback()
        raise
    
    finally:
        cursor.close()

def update_librarian(conn, staff_id, new_name=None, new_password=None):
    """Update a librarian's name and/or password."""
    cursor = conn.cursor()

    try:
        cursor.execute("SELECT login_id FROM staff WHERE staff_id = %s", (staff_id,))

        result = cursor.fetchone()
        if result is None:
            return False

        login_id = result[0]

        if new_name is None and new_password is None:
            return False

        if new_name is not None:
            cursor.execute("UPDATE staff SET name = %s WHERE staff_id = %s", (new_name, staff_id))

        if new_password is not None:
            cursor.execute("UPDATE authentication SET password = SHA2(%s, 256) WHERE login_id = %s", (new_password, login_id))

        conn.commit()
        return True
    
    except mysql.connector.Error:
        conn.rollback()
        raise

    finally:
        cursor.close()

def get_staff_audit(conn):
    """Return checkout and report activity for each staff member."""
    cursor = conn.cursor(dictionary=True)

    query = """
        SELECT
            s.staff_id,
            s.name AS staff_name,
            COUNT(DISTINCT r.reserve_id) AS checkouts_processed,
            COUNT(DISTINCT rep.report_no) AS reports_handled
        FROM staff s
        LEFT JOIN reserve r ON s.staff_id = r.staff_id
        LEFT JOIN reports rep ON s.staff_id = rep.staff_id
        GROUP BY s.staff_id, s.name
        ORDER BY checkouts_processed DESC
    """

    cursor.execute(query)
    results = cursor.fetchall()
    cursor.close()

    return results

def is_librarian(conn, login_id):
    """Check if a staff member is a librarian."""
    cursor = conn.cursor()

    query = "SELECT staff_id FROM staff WHERE login_id = %s"
    
    cursor.execute(query, (login_id,))
    result = cursor.fetchone()
    cursor.close()

    return result is not None