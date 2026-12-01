from fastapi import HTTPException
from mysql.connector import IntegrityError

from config.db import database
from queries import book_copy_queries as sql
from services.book_service import book_exists


def require_book(cursor, isbn):
    if not book_exists(cursor, isbn):
        raise HTTPException(404, 'Book not found.')


def require_copy(cursor, isbn, copy_id):
    cursor.execute(sql.GET_COPY, (isbn, copy_id))
    copy = cursor.fetchone()
    if copy is None:
        raise HTTPException(404, 'Copy not found for this book.')
    return copy


def list_copies(isbn):
    with database() as (_, cursor):
        require_book(cursor, isbn)
        cursor.execute(sql.LIST_COPIES, (isbn,))
        return cursor.fetchall()


def add_copy(isbn, data):
    try:
        with database() as (connection, cursor):
            require_book(cursor, isbn)
            cursor.execute(sql.ADD_COPY, (isbn, data['shelf_location'], data['copy_condition']))
            copy = require_copy(cursor, isbn, cursor.lastrowid)
            connection.commit()
            return copy
    except IntegrityError as error:
        if error.errno == 1452:
            raise HTTPException(409, 'This book no longer exists. Reload the catalog.') from None
        raise


def alter_copy(isbn, copy_id, changes):
    if not changes or not changes.keys() <= {'shelf_location', 'copy_condition'}:
        raise HTTPException(422, 'Provide supported copy fields to update.')
    with database() as (connection, cursor):
        require_copy(cursor, isbn, copy_id)
        assignments = ', '.join(f'{field} = %s' for field in changes)
        cursor.execute(sql.UPDATE_COPY.format(assignments=assignments), (*changes.values(), isbn, copy_id))
        copy = require_copy(cursor, isbn, copy_id)
        connection.commit()
        return copy


def delete_copy(isbn, copy_id):
    try:
        with database() as (connection, cursor):
            copy = require_copy(cursor, isbn, copy_id)
            if copy['has_loans']:
                raise HTTPException(409, 'Cannot delete a copy with borrowing history.')
            cursor.execute(sql.DELETE_COPY, (isbn, copy_id))
            connection.commit()
    except IntegrityError as error:
        if error.errno == 1451:
            raise HTTPException(409, 'Cannot delete a copy referenced by a loan.') from None
        raise
