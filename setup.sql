CREATE DATABASE LibraryDB;

CREATE TABLE IF NOT EXISTS Authors(
    auth_id int,
    name varchar(80),

    Primary Key(auth_id)
);

CREATE TABLE IF NOT EXISTS Staff(
    staff_id int,
    name varchar(80),

    Primary Key(staff_id)
);

CREATE TABLE IF NOT EXISTS Readers(
    reader_id int,
    email varchar(45) unique,
    name varchar(80),
    phone_no varchar(20),
    address varchar(80),

    Primary Key(reader_id)
);

CREATE TABLE IF NOT EXISTS Publisher(
    publisher_id int,
    name varchar(45),

    Primary Key(publisher_id)
);

CREATE TABLE IF NOT EXISTS Authentication(
    login_id int,
    reader_id int,
    password varchar(45) NOT NULL,

    Primary Key(login_id),
    Foreign Key(reader_id) REFERENCES Readers(reader_id) 
);

CREATE TABLE IF NOT EXISTS Books(
    ISBN varchar(13),
    auth_id int,
    title varchar(45),
    genre varchar(45),
    summary varchar(100),
    publisher_id int,
    publication_year int,

    Primary Key(ISBN),
    Foreign Key(publisher_id) REFERENCES Publisher(publisher_id),
    Foreign Key(auth_id) REFERENCES Authors(auth_id)
);

CREATE TABLE IF NOT EXISTS Reports(
    report_no int,
    issue varchar(80),
    reader_id int NOT NULL,
    ISBN varchar(13) NOT NULL,
    staff_id int,

    Primary Key(report_no),
    Foreign Key(reader_id) REFERENCES Readers(reader_id),
    Foreign Key (ISBN) REFERENCES Books(ISBN),
    Foreign Key (staff_id) REFERENCES Staff(staff_id)
);

CREATE TABLE IF NOT EXISTS Reserve(
    reserve_id int,
    reader_id int NOT NULL,
    ISBN varchar(13) NOT NULL,
    reserve_date DATE,
    due_date DATE,
    return_date DATE,

    Primary Key(reserve_id),
    Foreign Key (reader_id) REFERENCES Readers(reader_id),
    Foreign Key (ISBN) REFERENCES Books(ISBN)
);

CREATE TABLE IF NOT EXISTS Wrote(
    auth_id int NOT NULL,
    ISBN varchar(13) NOT NULL,

    PRIMARY KEY(auth_id, ISBN),
    FOREIGN KEY (auth_id) REFERENCES Authors(auth_id),
    FOREIGN KEY (ISBN) REFERENCES Books(ISBN)
);