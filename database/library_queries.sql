-- Search readers by name, email, or reader_id. Use parameterized query to prevent SQL injection.
-- (Change LIKE '%Alex%' to use '%s%' in actual implementation)
SELECT reader_id, name, email, phone_no, address
FROM readers
WHERE name LIKE CONCAT('%', :search_term, '%')
   OR email LIKE CONCAT('%', :search_term, '%')
   OR reader_id = :exact_id
ORDER BY name ASC;

-- Most borrowed books (top 10)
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
LIMIT 10;

-- Most popular genres
SELECT 
    b.genre,
    COUNT(r.reserve_id) AS total_checkouts
FROM books b
JOIN reserve r ON b.ISBN = r.ISBN
GROUP BY b.genre
ORDER BY total_checkouts DESC;

-- Current loans (checked out books)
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
ORDER BY r.due_date ASC;

-- Overdue loans (Use view or this version)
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
ORDER BY days_overdue DESC;

-- Overdue loans view
SELECT * FROM overdue_loans ORDER BY days_overdue DESC;

-- Book conditions from maintenance reports. Trace books needing inspection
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
   OR rep.report_no IS NOT NULL;

-- View all staff members
SELECT s.staff_id, s.name, a.login_id
FROM staff s
JOIN authentication a ON s.login_id = a.login_id
ORDER BY s.staff_id ASC;

-- Register a new librarian. Insert login credentials, then insert staff record linked to new login_id
INSERT INTO authentication (password) VALUES (SHA2(:password, 256));
INSERT INTO staff (name, login_id) VALUES (:staff_name, LAST_INSERT_ID());

-- Staff audit
SELECT 
    s.staff_id,
    s.name AS staff_name,
    COUNT(DISTINCT r.reserve_id) AS checkouts_processed,
    COUNT(DISTINCT rep.report_no) AS reports_handled
FROM staff s
LEFT JOIN reserve r ON s.staff_id = r.staff_id
LEFT JOIN reports rep ON s.staff_id = rep.staff_id
GROUP BY s.staff_id, s.name
ORDER BY checkouts_processed DESC;

-- Update an existing librarian's name
UPDATE staff
SET name = :new_name
WHERE staff_id = :staff_id;

-- Update an existing librarian's password
UPDATE authentication
SET password = SHA2(:new_password, 256)
WHERE login_id = (
    SELECT login_id
    FROM staff
    WHERE staff_id = :staff_id
);

-- Total number of books borrowed by each reader
SELECT
    rd.reader_id,
    rd.name AS reader_name,
    COUNT(r.reserve_id) AS total_borrowed
FROM readers rd
LEFT JOIN reserve r ON rd.reader_id = r.reader_id
GROUP BY rd.reader_id, rd.name
ORDER BY total_borrowed DESC;

-- Check whether a login belongs to a librarian
SELECT staff_id
FROM staff
WHERE login_id = :login_id;