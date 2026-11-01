CREATE TABLE IF NOT EXISTS Readers(
    reader_id INT,
    email VARCHAR(45) UNIQUE,
    name VARCHAR(80),
    phone_no VARCHAR(20),
    address VARCHAR(80),

    PRIMARY KEY(reader_id)
);

CREATE TABLE IF NOT EXISTS Authentication(
    login_id INT,
    reader_id INT NOT NULL,
    password VARCHAR(45) NOT NULL,

    PRIMARY KEY(login_id),
    FOREIGN KEY(reader_id) REFERENCES Readers(reader_id),
    UNIQUE(reader_id)
);

CREATE TABLE IF NOT EXISTS Publisher(
    publisher_id INT,
    name VARCHAR(45),

    PRIMARY KEY(publisher_id)
);

CREATE TABLE IF NOT EXISTS Books(
    ISBN VARCHAR(20),
    auth_no INT,
    title VARCHAR(45),
    genre VARCHAR(45),
    publisher_id INT,
    publication_year INT,

    PRIMARY KEY(ISBN),
    FOREIGN KEY(publisher_id) REFERENCES Publisher(publisher_id)
);

CREATE TABLE IF NOT EXISTS Staff(
    staff_id INT,
    name VARCHAR(80),

    PRIMARY KEY(staff_id)
);

CREATE TABLE IF NOT EXISTS Reports(
    report_no int,
    issue VARCHAR(80),
    reader_id int NOT NULL,
    ISBN VARCHAR(13) NOT NULL,
    staff_id INT,

    PRIMARY KEY(report_no),
    FOREIGN KEY(reader_id) REFERENCES Readers(reader_id),
    FOREIGN KEY(staff_id) REFERENCES Staff(staff_id),
    FOREIGN KEY(ISBN) REFERENCES Books(ISBN)
);

CREATE TABLE IF NOT EXISTS Reserve(
    reserve_id INT,
    reader_id INT NOT NULL,
    ISBN VARCHAR(13) NOT NULL,
    reserve_date DATE,
    due_date DATE,
    return_adte DATE,

    PRIMARY KEY(reserve_date),
    FOREIGN KEY(reader_id) REFERENCES Readers(reader_id),
    FOREIGN KEY(ISBN) REFERENCES Books(ISBN)
);