-- Simulation only: records fine credits, never card or billing details.
CREATE TABLE IF NOT EXISTS demo_fine_payments (
    reader_id INT NOT NULL,
    payment_id CHAR(36) NOT NULL,
    amount_cents INT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (reader_id, payment_id),
    FOREIGN KEY (reader_id) REFERENCES readers(reader_id) ON DELETE CASCADE,
    CONSTRAINT chk_demo_payment_positive CHECK (amount_cents > 0)
) ENGINE=InnoDB;
