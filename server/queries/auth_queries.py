
# REGISTER: create the login, then link a reader to its generated login_id.
#this query adds a new auth, taking in the users password and linking to a reader using its generated login_id
INSERT_LOGIN = """
    INSERT INTO authentication (password)
    VALUES (%s)
"""
# this query inserts a new reader into the readers table
INSERT_READER = """
    INSERT INTO readers (login_id, email, name, phone_no, address)
    VALUES (%s, %s, %s, %s, %s)
"""

# LOGIN: find the reader's stored password hash using their email
# Python's verify_password() checks the entered password against this hash
FIND_LOGIN = """
    SELECT readers.reader_id, authentication.login_id, authentication.password
    FROM readers
    JOIN authentication ON authentication.login_id = readers.login_id
    WHERE readers.email = %s
"""

# Compatibility only: upgrade a successful login from the original seed format
UPDATE_PASSWORD = """
    UPDATE authentication
    SET password = %s
    WHERE login_id = %s
"""

#READER INFORMATION: the browser's valid session identifies the reader
FIND_CURRENT_READER = """
    SELECT readers.reader_id, readers.name, readers.email,
           readers.phone_no, readers.address
    FROM readers
    JOIN reader_sessions ON reader_sessions.reader_id = readers.reader_id
    WHERE reader_sessions.token_hash = %s
      AND reader_sessions.expires_at > UTC_TIMESTAMP()
"""
#this query gets the current readers loans
# Fees are 25 cents per calendar day late; returning a book stops the daily fee.
# auth_service.reader_loans() supplies the rate parameter in cents.
FIND_READER_LOANS = """
    SELECT reserve.reserve_id, reserve.ISBN, books.title,
           authors.name AS author, books.genre,
           reserve.reserve_date, reserve.due_date, reserve.return_date,
           GREATEST(0, DATEDIFF(COALESCE(reserve.return_date, CURDATE()), reserve.due_date)) AS days_overdue,
           GREATEST(0, DATEDIFF(COALESCE(reserve.return_date, CURDATE()), reserve.due_date)) * %s AS late_fee_cents
    FROM reserve
    JOIN books ON books.ISBN = reserve.ISBN
    JOIN authors ON authors.auth_id = books.auth_id
    WHERE reserve.reader_id = %s
    ORDER BY reserve.reserve_date DESC, reserve.reserve_id DESC
"""

#SESSIONS: remember a login; delete its session when the reader logs out.
INSERT_SESSION = """
    INSERT INTO reader_sessions (token_hash, reader_id, expires_at)
    VALUES (%s, %s, %s)
"""

DELETE_SESSION = """
    DELETE FROM reader_sessions
    WHERE token_hash = %s
"""

DELETE_EXPIRED_SESSIONS = """
    DELETE FROM reader_sessions
    WHERE expires_at <= UTC_TIMESTAMP()
"""

CHECK_SESSION_TABLE = """
    SELECT 1 FROM reader_sessions LIMIT 0
"""
