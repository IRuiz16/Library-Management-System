-- Run once on an existing library_management database before using staff management.
USE library_management;
ALTER TABLE staff ADD COLUMN email VARCHAR(120) NULL UNIQUE;
-- Existing staff keep their login IDs; replace these placeholder emails as needed.
UPDATE staff SET email = CONCAT('staff-', staff_id, '@library.example') WHERE email IS NULL;
ALTER TABLE staff MODIFY COLUMN email VARCHAR(120) NOT NULL;
