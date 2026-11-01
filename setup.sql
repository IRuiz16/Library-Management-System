CREATE TABLE Authentication(
    login_id int,
    reader_id int,
    password varchar(45) NOT NULL,

    Primary Key(login_id)
    Foreign Key(reader_id) REFERENCES Readers(reader_id) 
)

CREATE TABLE Authors(
    auth_id int,
    name varchar(80),

    Primary Key(auth_id)
)

CREATE TABLE Books(
    ISBN varchar(20),
    auth_id int,
    title varchar(45),
    genre varchar(45),
    publisher_id int,
    publication year int,

    Primary Key(ISBN),
    Foreign Key(publisher_id) REFERENCES Publisher(publisher_id)
    Foreign Key(auth_id) REFERENCES Authors(auth_id)
)

CREATE TABLE Reports(
    report_no int,
    issue varchar(80),
    reader_id int NOT NULL,
    ISBN varchar(13) NOT NULL,
    staff_id int,

    Primary Key(report_no),
    Foreign Key(reader_id) REFERENCES Readers(reader_id)
    Foreign Key (staff_id) REFERENCES Staff(staff_id),
    Foreign Key (ISBN) REFERENCES Books(ISBN)
)

CREATE TABLE Staff(
    staff_id int,
    name varchar(80),

    Primary Key(staff_id)
)

CREATE TABLE Readers(
    reader_id int,
    email varchar(45) unique,
    name varchar(80),
    phone_no varchar(20),
    address varchar(80),

    Primary Key(reader_id)
)

CREATE TABLE Publisher(
    publisher_id int,
    name varchar(45),

    Primary Key(publisher_id)
)

CREATE TABLE Reserve(
    reserve_id int,
    reader_id int NOT NULL,
    ISBN varchar(13) NOT NULL,
    reserve_date DATE,
    due_date DATE,
    return_adte DATE,

    Primary Key(reserve_id),
    Foreign Key (reader_id) REFERENCES Readers(reader_id),
    Foreign Key (ISBN) REFERENCES Books(ISBN)
)