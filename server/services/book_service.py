from config.db import database
from queries import book_queries as sql
from queries import book_copy_queries as copy_sql
from fastapi import HTTPException
from mysql.connector import IntegrityError

def search_books(search_term: str | None = None):
    term = (search_term or '').strip()
    with database() as (_, cursor):
        if term:
            pattern = '%' + term.replace('!', '!!').replace('%', '!%').replace('_', '!_') + '%'
            cursor.execute(sql.SEARCH_BOOKS, (term, pattern, pattern))
        else:
            cursor.execute(sql.CATALOG_BOOKS)
        return cursor.fetchall()

def get_book(isbn: str):
    with database() as (_, cursor):
        cursor.execute(sql.BOOK_BY_ISBN, (isbn,))
        book = cursor.fetchone()
        if book is None:
            raise HTTPException(404, 'Book not found.')
        return book


def book_options():
    with database() as (_, cursor):
        cursor.execute(sql.LIST_AUTHORS)
        authors = cursor.fetchall()
        cursor.execute(sql.LIST_PUBLISHERS)
        return {'authors': authors, 'publishers': cursor.fetchall()}


def add_books(book_info):
    try:
        with database() as (connection, cursor):
            if book_exists(cursor, book_info.ISBN):
                raise HTTPException(409, 'A book with this ISBN already exists.')
            if not author_exists(cursor, book_info.auth_id):
                raise HTTPException(422, 'The selected author does not exist.')
            if not publisher_exists(cursor, book_info.publisher_id):
                raise HTTPException(422, 'The selected publisher does not exist.')
            cursor.execute(sql.ADD_BOOK, (
                book_info.ISBN, book_info.auth_id, book_info.title, book_info.genre,
                book_info.summary, book_info.publisher_id, book_info.publication_year,
            ))
            cursor.execute(copy_sql.ADD_COPY, (book_info.ISBN, book_info.shelf_location, 'GOOD'))
            connection.commit()
            return {'ISBN': book_info.ISBN, 'message': 'Book added with one available copy.'}
    except IntegrityError as error:
        if error.errno == 1062:
            raise HTTPException(409, 'A book with this ISBN already exists.') from None
        if error.errno == 1452:
            raise HTTPException(422, 'The selected author or publisher no longer exists.') from None
        raise


def alter_book(isbn: str, changes: dict):
    allowed_fields = {'auth_id', 'title', 'genre', 'summary', 'publisher_id', 'publication_year'}
    if not changes or not changes.keys() <= allowed_fields:
        raise HTTPException(422, 'Provide supported book fields to update.')
    try:
        with database() as (connection, cursor):
            if not book_exists(cursor, isbn):
                raise HTTPException(404, 'Book not found.')
            if 'auth_id' in changes and not author_exists(cursor, changes['auth_id']):
                raise HTTPException(422, 'The selected author does not exist.')
            if 'publisher_id' in changes and not publisher_exists(cursor, changes['publisher_id']):
                raise HTTPException(422, 'The selected publisher does not exist.')

            assignments = ', '.join(f'{field} = %s' for field in changes)
            cursor.execute(sql.UPDATE_BOOK.format(assignments=assignments), (*changes.values(), isbn))
            cursor.execute(sql.BOOK_BY_ISBN, (isbn,))
            book = cursor.fetchone()
            if book is None:
                raise HTTPException(404, 'Book not found.')
            connection.commit()
            return book
    except IntegrityError as error:
        if error.errno == 1452:
            raise HTTPException(422, 'The selected author or publisher no longer exists.') from None
        raise

def delete_book(isbn: str):
    try:
        with database() as (connection, cursor):
            if not book_exists(cursor, isbn):
                raise HTTPException(404, 'Book not found.')
            cursor.execute(sql.CHECK_BOOK_REFERENCES, (isbn, isbn, isbn, isbn))
            if cursor.fetchone() is not None:
                raise HTTPException(409, 'Cannot delete a book with existing copies, loans, reports, or holds.')
            cursor.execute(sql.DELETE_BOOK, (isbn,))
            connection.commit()
    except IntegrityError as error:
        # A related record may be added after the reference check.
        if error.errno == 1451:
            raise HTTPException(409, 'Cannot delete a book referenced by other records.') from None
        raise


# verifies the data before putting the book in

def book_exists(cursor, ISBN: str) -> bool:
    cursor.execute(sql.CHECK_BOOK_EXISTS, (ISBN,))
    return cursor.fetchone() is not None


def author_exists(cursor, auth_id: int) -> bool:
    cursor.execute(sql.CHECK_AUTHOR_EXISTS, (auth_id,))
    return cursor.fetchone() is not None


def publisher_exists(cursor, publisher_id: int) -> bool:
    cursor.execute(sql.CHECK_PUBLISHER_EXISTS, (publisher_id,))
    return cursor.fetchone() is not None
