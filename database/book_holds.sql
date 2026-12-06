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
