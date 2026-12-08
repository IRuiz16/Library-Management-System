-- Run once on an existing database created before staff email support.
-- Existing staff can continue signing in with their numeric login IDs.
ALTER TABLE staff
    ADD COLUMN email VARCHAR(120) NULL;

CREATE UNIQUE INDEX uq_staff_email ON staff (email);
