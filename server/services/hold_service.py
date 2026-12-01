from pathlib import Path
from fastapi import HTTPException
from mysql.connector import Error as DatabaseError, IntegrityError

from config.db import database
from queries import hold_queries as sql


def initialize_holds():
    try:
        with database() as (_, cursor):
            cursor.execute(sql.CHECK_TABLE)
            cursor.fetchall()
        return
    except DatabaseError as error:
        if error.errno != 1146:
            raise
    migration = Path(__file__).resolve().parents[2] / 'database' / 'book_holds.sql'
    with database() as (connection, cursor):
        cursor.execute(migration.read_text(encoding='utf-8'))
        connection.commit()


def list_holds(reader_id):
    with database() as (_, cursor):
        cursor.execute(sql.LIST_HOLDS, (reader_id,))
        return cursor.fetchall()


def place_hold(reader_id, isbn):
    try:
        with database() as (connection, cursor):
            # Serialize hold requests for this title before checking availability.
            cursor.execute(sql.LOCK_BOOK, (isbn,))
            if cursor.fetchone() is None:
                raise HTTPException(404, 'Book not found.')
            cursor.execute(sql.FIND_ACTIVE_HOLD, (reader_id, isbn))
            if cursor.fetchone() is not None:
                raise HTTPException(409, 'You already have a hold on this book.')
            cursor.execute(sql.AVAILABLE_COPY, (isbn,))
            if cursor.fetchone() is not None:
                raise HTTPException(409, 'Copies are available. Visit your librarian to check one out.')
            cursor.execute(sql.INSERT_HOLD, (reader_id, isbn))
            hold_id = cursor.lastrowid
            cursor.execute(sql.GET_HOLD, (hold_id, reader_id))
            hold = cursor.fetchone()
            connection.commit()
            return hold
    except IntegrityError as error:
        if error.errno == 1062:
            raise HTTPException(409, 'You already have a hold on this book.') from None
        if error.errno == 1452:
            raise HTTPException(409, 'The book or reader account no longer exists. Reload the page.') from None
        raise


def cancel_hold(reader_id, hold_id):
    with database() as (connection, cursor):
        cursor.execute(sql.GET_HOLD, (hold_id, reader_id))
        hold = cursor.fetchone()
        if hold is None:
            raise HTTPException(404, 'Hold not found.')
        # Use the same title lock and ordering as placement.
        cursor.execute(sql.LOCK_BOOK, (hold['ISBN'],))
        cursor.fetchone()
        cursor.execute(sql.CANCEL_HOLD, (hold_id, reader_id))
        connection.commit()
