-- Additive migration: select your existing library database before running.
-- Also created automatically at API startup. No reader/book data is removed.
CREATE TABLE IF NOT EXISTS reader_sessions (
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    reader_id INT NOT NULL,
    expires_at DATETIME NOT NULL,
    FOREIGN KEY (reader_id) REFERENCES readers(reader_id) ON DELETE CASCADE,
    INDEX idx_reader_sessions_expiry (expires_at)
) ENGINE=InnoDB;
