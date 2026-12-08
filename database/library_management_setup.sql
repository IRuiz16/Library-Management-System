-- Library Database Management System | CSC 3320 | MySQL 8.0+
-- Rebuilds library_management, then loads demonstration seed data.
-- Re-running this script DELETES the existing library_management database.

DROP DATABASE IF EXISTS library_management;
CREATE DATABASE library_management CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE library_management;

CREATE TABLE authors (
  auth_id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(80) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE publisher (
  publisher_id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB;

CREATE TABLE authentication (
    login_id INT PRIMARY KEY AUTO_INCREMENT,
    password VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE staff (
    staff_id INT PRIMARY KEY AUTO_INCREMENT,
    login_id INT UNIQUE,
    name VARCHAR(80) NOT NULL,
    email VARCHAR(120) NOT NULL UNIQUE,
    FOREIGN KEY (login_id) REFERENCES authentication(login_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE readers (
    reader_id INT PRIMARY KEY AUTO_INCREMENT,
    login_id INT UNIQUE,
    email VARCHAR(120) NOT NULL UNIQUE,
    name VARCHAR(80) NOT NULL,
    phone_no VARCHAR(25),
    address VARCHAR(160),
    FOREIGN KEY (login_id) REFERENCES authentication(login_id)
        ON DELETE CASCADE
) ENGINE=InnoDB;

-- Simulation credits only; no card or billing information is stored.
CREATE TABLE IF NOT EXISTS demo_fine_payments (
    reader_id INT NOT NULL,
    payment_id CHAR(36) NOT NULL,
    amount_cents INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (reader_id, payment_id),
    FOREIGN KEY (reader_id) REFERENCES readers(reader_id) ON DELETE CASCADE,
    CONSTRAINT chk_demo_payment_positive CHECK (amount_cents > 0)
) ENGINE=InnoDB;

CREATE TABLE books (
  ISBN CHAR(13) PRIMARY KEY,
  auth_id INT NOT NULL,
  title VARCHAR(150) NOT NULL,
  genre VARCHAR(45) NOT NULL,
  summary VARCHAR(500),
  publisher_id INT NOT NULL,
  publication_year SMALLINT NOT NULL,
  FOREIGN KEY (auth_id) REFERENCES authors(auth_id),
  FOREIGN KEY (publisher_id) REFERENCES publisher(publisher_id)
) ENGINE=InnoDB;

-- Kept to match the ERD; seed data uses one author per book (same as books.auth_id).
CREATE TABLE wrote (
  auth_id INT NOT NULL,
  ISBN CHAR(13) NOT NULL,
  PRIMARY KEY (auth_id, ISBN),
  FOREIGN KEY (auth_id) REFERENCES authors(auth_id),
  FOREIGN KEY (ISBN) REFERENCES books(ISBN) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE book_copies (
  copy_id INT PRIMARY KEY AUTO_INCREMENT,
  ISBN CHAR(13) NOT NULL,
  shelf_location VARCHAR(30) NOT NULL,
  copy_condition ENUM('GOOD','FAIR','REPAIR') NOT NULL DEFAULT 'GOOD',
  UNIQUE KEY uq_copy_isbn (copy_id, ISBN),
  FOREIGN KEY (ISBN) REFERENCES books(ISBN),
  INDEX idx_copies_isbn (ISBN)
) ENGINE=InnoDB;

-- NULL return_date means the copy is currently checked out.
CREATE TABLE reserve (
  reserve_id INT PRIMARY KEY AUTO_INCREMENT,
  reader_id INT NOT NULL,
  ISBN CHAR(13) NOT NULL,
  copy_id INT NOT NULL,
  staff_id INT,
  reserve_date DATE NOT NULL,
  due_date DATE NOT NULL,
  return_date DATE NULL,
  active_copy_id INT GENERATED ALWAYS AS
    (CASE WHEN return_date IS NULL THEN copy_id ELSE NULL END) STORED,
  CONSTRAINT uq_active_copy UNIQUE (active_copy_id),
  FOREIGN KEY (reader_id) REFERENCES readers(reader_id),
  FOREIGN KEY (ISBN) REFERENCES books(ISBN),
  FOREIGN KEY (copy_id, ISBN) REFERENCES book_copies(copy_id, ISBN),
  FOREIGN KEY (staff_id) REFERENCES staff(staff_id),
  CONSTRAINT chk_return_date CHECK (return_date IS NULL OR return_date >= reserve_date),
  INDEX idx_reserve_reader (reader_id),
  INDEX idx_reserve_due (due_date, return_date)
) ENGINE=InnoDB;

-- Additive migration, also applied automatically at API startup.
-- The existing reserve table continues to represent physical-copy loans.
CREATE TABLE IF NOT EXISTS book_holds (
    hold_id INT PRIMARY KEY AUTO_INCREMENT,
    reader_id INT NOT NULL,
    ISBN CHAR(13) NOT NULL,
    status ENUM('WAITING', 'CANCELLED', 'FULFILLED') NOT NULL DEFAULT 'WAITING',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Keep reader_id out of the generated expression: its FK uses ON DELETE CASCADE.
    active_hold TINYINT GENERATED ALWAYS AS
        (CASE WHEN status = 'WAITING' THEN 1 ELSE NULL END) STORED,
    CONSTRAINT uq_waiting_book_hold UNIQUE (ISBN, reader_id, active_hold),
    FOREIGN KEY (reader_id) REFERENCES readers(reader_id) ON DELETE CASCADE,
    FOREIGN KEY (ISBN) REFERENCES books(ISBN),
    INDEX idx_book_hold_queue (ISBN, status, hold_id),
    INDEX idx_reader_holds (reader_id, status, hold_id)
) ENGINE=InnoDB;


CREATE TABLE reports (
  report_no INT PRIMARY KEY AUTO_INCREMENT,
  issue VARCHAR(255) NOT NULL,
  reader_id INT NOT NULL,
  ISBN CHAR(13) NOT NULL,
  staff_id INT,
  FOREIGN KEY (reader_id) REFERENCES readers(reader_id),
  FOREIGN KEY (ISBN) REFERENCES books(ISBN),
  FOREIGN KEY (staff_id) REFERENCES staff(staff_id)
) ENGINE=InnoDB;

INSERT INTO authors (auth_id, name) VALUES
  (1, 'Avery Young'),
  (2, 'Jordan Nguyen'),
  (3, 'Morgan Carter'),
  (4, 'Taylor Diaz'),
  (5, 'Riley Wright'),
  (6, 'Casey Singh'),
  (7, 'Parker Kim'),
  (8, 'Quinn Ross'),
  (9, 'Jamie Morgan'),
  (10, 'Alex Reed'),
  (11, 'Skyler Foster'),
  (12, 'Drew Price'),
  (13, 'Reese Bell'),
  (14, 'Rowan Cook'),
  (15, 'Emerson Hughes'),
  (16, 'Finley Long'),
  (17, 'Sage Sanders'),
  (18, 'Blake Ward'),
  (19, 'Cameron Gray'),
  (20, 'Harper Murphy'),
  (21, 'Ellis Ortiz'),
  (22, 'Peyton Flores'),
  (23, 'Dakota Bailey'),
  (24, 'Hayden Stone'),
  (25, 'Jules Bennett'),
  (26, 'Kendall Chen'),
  (27, 'Logan Patel'),
  (28, 'Milan Rivera'),
  (29, 'Noel Brooks'),
  (30, 'Robin Martin');

INSERT INTO publisher (publisher_id, name) VALUES
  (1, 'Cedar House Press'),
  (2, 'Northwind Publishing'),
  (3, 'Silverline Books'),
  (4, 'Horizon Ink'),
  (5, 'Maple Grove Editions'),
  (6, 'Blue Harbor Press'),
  (7, 'Stonebridge Publishing'),
  (8, 'Sunrise House'),
  (9, 'Willow Creek Books'),
  (10, 'Summit Ridge Media');

INSERT INTO staff (staff_id, name, email) VALUES
  (1, 'Nora Williams', 'nora.williams@library.com'),
  (2, 'Owen Davis', 'owen.davis@library.com'),
  (3, 'Leah Thompson', 'leah.thompson@library.com'),
  (4, 'Ethan Morales', 'ethan.morales@library.com'),
  (5, 'Maya Jackson', 'maya.jackson@library.com'),
  (6, 'Theo Collins', 'theo.collins@library.com');

INSERT INTO readers (reader_id, email, name, phone_no, address) VALUES
  (1, 'reader01@example.com', 'Avery Bennett', '555-010-0001', '100 Sample Street, Milwaukee, WI'),
  (2, 'reader02@example.com', 'Jordan Chen', '555-010-0002', '107 Sample Street, Milwaukee, WI'),
  (3, 'reader03@example.com', 'Morgan Patel', '555-010-0003', '114 Sample Street, Milwaukee, WI'),
  (4, 'reader04@example.com', 'Taylor Rivera', '555-010-0004', '121 Sample Street, Milwaukee, WI'),
  (5, 'reader05@example.com', 'Riley Brooks', '555-010-0005', '128 Sample Street, Milwaukee, WI'),
  (6, 'reader06@example.com', 'Casey Martin', '555-010-0006', '135 Sample Street, Milwaukee, WI'),
  (7, 'reader07@example.com', 'Parker Young', '555-010-0007', '142 Sample Street, Milwaukee, WI'),
  (8, 'reader08@example.com', 'Quinn Nguyen', '555-010-0008', '149 Sample Street, Milwaukee, WI'),
  (9, 'reader09@example.com', 'Jamie Carter', '555-010-0009', '156 Sample Street, Milwaukee, WI'),
  (10, 'reader10@example.com', 'Alex Diaz', '555-010-0010', '163 Sample Street, Milwaukee, WI'),
  (11, 'reader11@example.com', 'Skyler Wright', '555-010-0011', '170 Sample Street, Milwaukee, WI'),
  (12, 'reader12@example.com', 'Drew Singh', '555-010-0012', '177 Sample Street, Milwaukee, WI'),
  (13, 'reader13@example.com', 'Reese Kim', '555-010-0013', '184 Sample Street, Milwaukee, WI'),
  (14, 'reader14@example.com', 'Rowan Ross', '555-010-0014', '191 Sample Street, Milwaukee, WI'),
  (15, 'reader15@example.com', 'Emerson Morgan', '555-010-0015', '198 Sample Street, Milwaukee, WI'),
  (16, 'reader16@example.com', 'Finley Reed', '555-010-0016', '205 Sample Street, Milwaukee, WI'),
  (17, 'reader17@example.com', 'Sage Foster', '555-010-0017', '212 Sample Street, Milwaukee, WI'),
  (18, 'reader18@example.com', 'Blake Price', '555-010-0018', '219 Sample Street, Milwaukee, WI'),
  (19, 'reader19@example.com', 'Cameron Bell', '555-010-0019', '226 Sample Street, Milwaukee, WI'),
  (20, 'reader20@example.com', 'Harper Cook', '555-010-0020', '233 Sample Street, Milwaukee, WI'),
  (21, 'reader21@example.com', 'Ellis Hughes', '555-010-0021', '240 Sample Street, Milwaukee, WI'),
  (22, 'reader22@example.com', 'Peyton Long', '555-010-0022', '247 Sample Street, Milwaukee, WI'),
  (23, 'reader23@example.com', 'Dakota Sanders', '555-010-0023', '254 Sample Street, Milwaukee, WI'),
  (24, 'reader24@example.com', 'Hayden Ward', '555-010-0024', '261 Sample Street, Milwaukee, WI'),
  (25, 'reader25@example.com', 'Jules Gray', '555-010-0025', '268 Sample Street, Milwaukee, WI'),
  (26, 'reader26@example.com', 'Kendall Murphy', '555-010-0026', '275 Sample Street, Milwaukee, WI'),
  (27, 'reader27@example.com', 'Logan Ortiz', '555-010-0027', '282 Sample Street, Milwaukee, WI'),
  (28, 'reader28@example.com', 'Milan Flores', '555-010-0028', '289 Sample Street, Milwaukee, WI'),
  (29, 'reader29@example.com', 'Noel Bailey', '555-010-0029', '296 Sample Street, Milwaukee, WI'),
  (30, 'reader30@example.com', 'Robin Stone', '555-010-0030', '303 Sample Street, Milwaukee, WI');

INSERT INTO authentication (login_id, password)
SELECT reader_id, SHA2('LibraryDemo2026!', 256)
FROM readers;

UPDATE readers
SET login_id = reader_id
WHERE reader_id > 0;

INSERT INTO authentication (login_id, password)
SELECT staff_id + 30, SHA2('LibraryDemo2026!', 256)
FROM staff;

UPDATE staff
SET login_id = staff_id + 30
WHERE staff_id > 0;

INSERT INTO books (ISBN, auth_id, title, genre, summary, publisher_id, publication_year) VALUES
  ('9780000000001', 1, 'The Lantern Archive', 'Mystery', 'A fictional library catalog entry for The Lantern Archive.', 1, 2018),
  ('9780000000002', 2, 'A Map of Quiet Places', 'Fiction', 'A fictional library catalog entry for A Map of Quiet Places.', 2, 2021),
  ('9780000000003', 3, 'Beyond the Red Horizon', 'Science Fiction', 'A fictional library catalog entry for Beyond the Red Horizon.', 3, 2019),
  ('9780000000004', 4, 'The Clockmaker''s Secret', 'Mystery', 'A fictional library catalog entry for The Clockmaker''s Secret.', 4, 2016),
  ('9780000000005', 5, 'Gardens After Rain', 'Romance', 'A fictional library catalog entry for Gardens After Rain.', 5, 2020),
  ('9780000000006', 6, 'The Last Lighthouse', 'Thriller', 'A fictional library catalog entry for The Last Lighthouse.', 6, 2017),
  ('9780000000007', 7, 'Ocean of Paper', 'Literary Fiction', 'A fictional library catalog entry for Ocean of Paper.', 7, 2022),
  ('9780000000008', 8, 'Under Copper Skies', 'Fantasy', 'A fictional library catalog entry for Under Copper Skies.', 8, 2015),
  ('9780000000009', 9, 'A History of Small Things', 'History', 'A fictional library catalog entry for A History of Small Things.', 9, 2014),
  ('9780000000010', 10, 'The Winter Orchard', 'Fiction', 'A fictional library catalog entry for The Winter Orchard.', 10, 2023),
  ('9780000000011', 11, 'How Cities Grow', 'Nonfiction', 'A fictional library catalog entry for How Cities Grow.', 1, 2018),
  ('9780000000012', 12, 'The Glass River', 'Fantasy', 'A fictional library catalog entry for The Glass River.', 2, 2020),
  ('9780000000013', 13, 'Letters from Tomorrow', 'Science Fiction', 'A fictional library catalog entry for Letters from Tomorrow.', 3, 2024),
  ('9780000000014', 14, 'The Baker''s Notebook', 'Cooking', 'A fictional library catalog entry for The Baker''s Notebook.', 4, 2021),
  ('9780000000015', 15, 'Patterns in Nature', 'Science', 'A fictional library catalog entry for Patterns in Nature.', 5, 2019),
  ('9780000000016', 16, 'Where the Wildflowers Go', 'Romance', 'A fictional library catalog entry for Where the Wildflowers Go.', 6, 2022),
  ('9780000000017', 17, 'The Missing Portrait', 'Mystery', 'A fictional library catalog entry for The Missing Portrait.', 7, 2013),
  ('9780000000018', 18, 'Introduction to Databases', 'Technology', 'A fictional library catalog entry for Introduction to Databases.', 8, 2025),
  ('9780000000019', 19, 'The Quiet Algorithm', 'Technology', 'A fictional library catalog entry for The Quiet Algorithm.', 9, 2024),
  ('9780000000020', 20, 'Mountains Between Us', 'Adventure', 'A fictional library catalog entry for Mountains Between Us.', 10, 2018),
  ('9780000000021', 21, 'Beneath the Elm Tree', 'Fiction', 'A fictional library catalog entry for Beneath the Elm Tree.', 1, 2016),
  ('9780000000022', 22, 'A Beginner''s Guide to Birds', 'Nature', 'A fictional library catalog entry for A Beginner''s Guide to Birds.', 2, 2023),
  ('9780000000023', 23, 'An Atlas of Forgotten Roads', 'Adventure', 'A fictional library catalog entry for An Atlas of Forgotten Roads.', 3, 2020),
  ('9780000000024', 24, 'Rivers and Civilizations', 'History', 'A fictional library catalog entry for Rivers and Civilizations.', 4, 2017),
  ('9780000000025', 25, 'The Midnight Observatory', 'Science Fiction', 'A fictional library catalog entry for The Midnight Observatory.', 5, 2025),
  ('9780000000026', 26, 'Practical Python Projects', 'Technology', 'A fictional library catalog entry for Practical Python Projects.', 6, 2022),
  ('9780000000027', 27, 'The Color of Autumn', 'Poetry', 'A fictional library catalog entry for The Color of Autumn.', 7, 2019),
  ('9780000000028', 28, 'Secrets of the Old Library', 'Mystery', 'A fictional library catalog entry for Secrets of the Old Library.', 8, 2024),
  ('9780000000029', 29, 'Everyday Nutrition', 'Health', 'A fictional library catalog entry for Everyday Nutrition.', 9, 2021),
  ('9780000000030', 30, 'The Starlit Garden', 'Fantasy', 'A fictional library catalog entry for The Starlit Garden.', 10, 2023);

INSERT INTO wrote (auth_id, ISBN) VALUES
  (1, '9780000000001'),
  (2, '9780000000002'),
  (3, '9780000000003'),
  (4, '9780000000004'),
  (5, '9780000000005'),
  (6, '9780000000006'),
  (7, '9780000000007'),
  (8, '9780000000008'),
  (9, '9780000000009'),
  (10, '9780000000010'),
  (11, '9780000000011'),
  (12, '9780000000012'),
  (13, '9780000000013'),
  (14, '9780000000014'),
  (15, '9780000000015'),
  (16, '9780000000016'),
  (17, '9780000000017'),
  (18, '9780000000018'),
  (19, '9780000000019'),
  (20, '9780000000020'),
  (21, '9780000000021'),
  (22, '9780000000022'),
  (23, '9780000000023'),
  (24, '9780000000024'),
  (25, '9780000000025'),
  (26, '9780000000026'),
  (27, '9780000000027'),
  (28, '9780000000028'),
  (29, '9780000000029'),
  (30, '9780000000030');

INSERT INTO book_copies (copy_id, ISBN, shelf_location, copy_condition) VALUES
  (1, '9780000000001', 'A-01', 'GOOD'),
  (2, '9780000000001', 'A-01-B', 'FAIR'),
  (3, '9780000000002', 'A-02', 'GOOD'),
  (4, '9780000000002', 'A-02-B', 'GOOD'),
  (5, '9780000000003', 'A-03', 'GOOD'),
  (6, '9780000000003', 'A-03-B', 'GOOD'),
  (7, '9780000000004', 'A-04', 'GOOD'),
  (8, '9780000000004', 'A-04-B', 'GOOD'),
  (9, '9780000000005', 'A-05', 'GOOD'),
  (10, '9780000000005', 'A-05-B', 'GOOD'),
  (11, '9780000000006', 'A-06', 'GOOD'),
  (12, '9780000000006', 'A-06-B', 'FAIR'),
  (13, '9780000000007', 'A-07', 'GOOD'),
  (14, '9780000000007', 'A-07-B', 'GOOD'),
  (15, '9780000000008', 'A-08', 'GOOD'),
  (16, '9780000000008', 'A-08-B', 'GOOD'),
  (17, '9780000000009', 'A-09', 'GOOD'),
  (18, '9780000000009', 'A-09-B', 'GOOD'),
  (19, '9780000000010', 'A-10', 'GOOD'),
  (20, '9780000000010', 'A-10-B', 'GOOD'),
  (21, '9780000000011', 'B-01', 'GOOD'),
  (22, '9780000000011', 'B-01-B', 'FAIR'),
  (23, '9780000000012', 'B-02', 'GOOD'),
  (24, '9780000000012', 'B-02-B', 'GOOD'),
  (25, '9780000000013', 'B-03', 'GOOD'),
  (26, '9780000000013', 'B-03-B', 'GOOD'),
  (27, '9780000000014', 'B-04', 'GOOD'),
  (28, '9780000000014', 'B-04-B', 'GOOD'),
  (29, '9780000000015', 'B-05', 'GOOD'),
  (30, '9780000000015', 'B-05-B', 'GOOD'),
  (31, '9780000000016', 'B-06', 'GOOD'),
  (32, '9780000000017', 'B-07', 'GOOD'),
  (33, '9780000000018', 'B-08', 'GOOD'),
  (34, '9780000000019', 'B-09', 'GOOD'),
  (35, '9780000000020', 'B-10', 'GOOD'),
  (36, '9780000000021', 'C-01', 'GOOD'),
  (37, '9780000000022', 'C-02', 'GOOD'),
  (38, '9780000000023', 'C-03', 'GOOD'),
  (39, '9780000000024', 'C-04', 'GOOD'),
  (40, '9780000000025', 'C-05', 'GOOD'),
  (41, '9780000000026', 'C-06', 'GOOD'),
  (42, '9780000000027', 'C-07', 'GOOD'),
  (43, '9780000000028', 'C-08', 'GOOD'),
  (44, '9780000000029', 'C-09', 'GOOD'),
  (45, '9780000000030', 'C-10', 'GOOD');

INSERT INTO reserve (reserve_id, reader_id, ISBN, copy_id, staff_id, reserve_date, due_date, return_date) VALUES
  (1, 1, '9780000000001', 1, 1, '2026-10-05', '2026-10-19', NULL),
  (2, 4, '9780000000001', 2, 2, '2026-10-06', '2026-10-20', NULL),
  (3, 7, '9780000000002', 3, 3, '2026-10-07', '2026-10-21', NULL),
  (4, 10, '9780000000002', 4, 4, '2026-10-08', '2026-10-22', NULL),
  (5, 13, '9780000000003', 5, 5, '2026-10-09', '2026-10-23', NULL),
  (6, 16, '9780000000003', 6, 6, '2026-10-10', '2026-10-24', NULL),
  (7, 19, '9780000000004', 7, 1, '2026-10-11', '2026-10-25', NULL),
  (8, 22, '9780000000004', 8, 2, '2026-10-12', '2026-10-26', NULL),
  (9, 25, '9780000000005', 9, 3, '2026-10-13', '2026-10-27', NULL),
  (10, 28, '9780000000005', 10, 4, '2026-10-14', '2026-10-28', NULL),
  (11, 1, '9780000000006', 11, 5, '2026-11-01', '2026-11-15', NULL),
  (12, 4, '9780000000006', 12, 6, '2026-11-02', '2026-11-16', NULL),
  (13, 7, '9780000000007', 13, 1, '2026-11-03', '2026-11-17', NULL),
  (14, 10, '9780000000007', 14, 2, '2026-11-04', '2026-11-18', NULL),
  (15, 13, '9780000000008', 15, 3, '2026-11-05', '2026-11-19', NULL),
  (16, 16, '9780000000008', 16, 4, '2026-11-06', '2026-11-20', NULL),
  (17, 19, '9780000000009', 17, 5, '2026-11-07', '2026-11-21', NULL),
  (18, 22, '9780000000009', 18, 6, '2026-11-08', '2026-11-22', NULL),
  (19, 25, '9780000000010', 19, 1, '2026-09-04', '2026-09-18', '2026-09-16'),
  (20, 28, '9780000000010', 20, 2, '2026-09-05', '2026-09-19', '2026-09-18'),
  (21, 1, '9780000000011', 21, 3, '2026-09-06', '2026-09-20', '2026-09-20'),
  (22, 4, '9780000000011', 22, 4, '2026-09-07', '2026-09-21', '2026-09-15'),
  (23, 7, '9780000000012', 23, 5, '2026-09-08', '2026-09-22', '2026-09-17'),
  (24, 10, '9780000000012', 24, 6, '2026-09-09', '2026-09-23', '2026-09-19'),
  (25, 13, '9780000000013', 25, 1, '2026-09-10', '2026-09-24', '2026-09-21'),
  (26, 16, '9780000000013', 26, 2, '2026-09-11', '2026-09-25', '2026-09-23'),
  (27, 19, '9780000000014', 27, 3, '2026-09-12', '2026-09-26', '2026-09-25'),
  (28, 22, '9780000000014', 28, 4, '2026-09-13', '2026-09-27', '2026-09-27'),
  (29, 25, '9780000000015', 29, 5, '2026-09-14', '2026-09-28', '2026-09-22'),
  (30, 28, '9780000000015', 30, 6, '2026-09-15', '2026-09-29', '2026-09-24');

INSERT INTO reports (report_no, issue, reader_id, ISBN, staff_id) VALUES
  (1, 'Damaged cover', 1, '9780000000001', 1),
  (2, 'Missing barcode label', 2, '9780000000003', 2),
  (3, 'Loose pages', 3, '9780000000005', 3),
  (4, 'Water damage reported', 4, '9780000000007', 4),
  (5, 'Incorrect shelf label', 5, '9780000000009', 5),
  (6, 'Torn dust jacket', 6, '9780000000011', 6),
  (7, 'Book needs rebinding', 7, '9780000000013', 1),
  (8, 'Unreadable page', 8, '9780000000015', 2),
  (9, 'Broken spine', 9, '9780000000017', 3),
  (10, 'Missing illustration', 10, '9780000000019', 4),
  (11, 'Damaged cover', 11, '9780000000021', 5),
  (12, 'Missing barcode label', 12, '9780000000023', 6);

CREATE VIEW book_availability AS
SELECT b.ISBN, b.title,
       COUNT(DISTINCT c.copy_id) AS total_copies,
       COUNT(DISTINCT CASE WHEN r.return_date IS NULL THEN r.copy_id END) AS checked_out_copies,
       COUNT(DISTINCT c.copy_id) - COUNT(DISTINCT CASE WHEN r.return_date IS NULL THEN r.copy_id END) AS available_copies
FROM books AS b
LEFT JOIN book_copies AS c ON c.ISBN = b.ISBN
LEFT JOIN reserve AS r ON r.copy_id = c.copy_id AND r.return_date IS NULL
GROUP BY b.ISBN, b.title;

CREATE VIEW overdue_loans AS
SELECT r.reserve_id, rd.name AS reader_name, b.title, r.copy_id,
       r.reserve_date, r.due_date,
       DATEDIFF(CURDATE(), r.due_date) AS days_overdue
FROM reserve AS r
JOIN readers AS rd ON rd.reader_id = r.reader_id
JOIN books AS b ON b.ISBN = r.ISBN
WHERE r.return_date IS NULL AND r.due_date < CURDATE();
