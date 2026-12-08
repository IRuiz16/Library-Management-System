-- Run once against an existing library database before using librarian checkout.
ALTER TABLE book_holds
    MODIFY COLUMN status ENUM('WAITING', 'CANCELLED', 'FULFILLED')
    NOT NULL DEFAULT 'WAITING';
