-- Run once on an existing library_management database before using staff management.
USE library_management;
ALTER TABLE staff ADD COLUMN email VARCHAR(120) NULL UNIQUE;
-- Reuse staff-management seed emails for matching demonstration staff.
-- Other existing staff receive unique placeholders that can be replaced.
UPDATE staff SET email = CASE
    WHEN staff_id = 1 AND name = 'Nora Williams' THEN 'nora.williams@library.com'
    WHEN staff_id = 2 AND name = 'Owen Davis' THEN 'owen.davis@library.com'
    WHEN staff_id = 3 AND name = 'Leah Thompson' THEN 'leah.thompson@library.com'
    WHEN staff_id = 4 AND name = 'Ethan Morales' THEN 'ethan.morales@library.com'
    WHEN staff_id = 5 AND name = 'Maya Jackson' THEN 'maya.jackson@library.com'
    WHEN staff_id = 6 AND name = 'Theo Collins' THEN 'theo.collins@library.com'
    ELSE CONCAT('staff-', staff_id, '@library.example')
END WHERE email IS NULL;
ALTER TABLE staff MODIFY COLUMN email VARCHAR(120) NOT NULL;
