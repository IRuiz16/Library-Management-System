"""Calculate assessed fines in integer cents, never floating point dollars."""
from datetime import date, datetime
from pathlib import Path

from fastapi import HTTPException
from mysql.connector import Error as DatabaseError

from config.db import database
from queries import fine_queries as sql

DAILY_FINE_CENTS = 25
HOLD_LIMIT_CENTS = 500


def as_date(value):
    if isinstance(value, datetime):
        return value.date()
    return value if isinstance(value, date) else date.fromisoformat(value[:10])


def calculate_fine_cents(due_date, return_date):
    if return_date is None:
        return 0  # Assess the fine when the copy is returned.
    return max(0, (as_date(return_date) - as_date(due_date)).days) * DAILY_FINE_CENTS


def reader_fines(reader_id, cursor=None):
    if cursor is None:
        with database() as (_, cursor):
            return reader_fines(reader_id, cursor)
    cursor.execute(sql.RETURNED_LOANS, (reader_id,))
    balance = sum(calculate_fine_cents(loan['due_date'], loan['return_date'])
                  for loan in cursor.fetchall())
    cursor.execute(sql.PAID_TOTAL, (reader_id,))
    balance = max(0, balance - int(cursor.fetchone()['paid_cents']))
    return {
        'fine_balance_cents': balance,
        'hold_blocked': balance >= HOLD_LIMIT_CENTS,
        'daily_fine_cents': DAILY_FINE_CENTS,
        'hold_limit_cents': HOLD_LIMIT_CENTS,
    }


def pay_demo_fines(reader_id, amount_cents, payment_id):
    """Apply a simulated credit atomically; repeat submissions cannot charge twice."""
    with database() as (connection, cursor):
        cursor.execute(sql.LOCK_READER, (reader_id,))
        if cursor.fetchone() is None:
            raise HTTPException(404, 'Reader not found.')
        cursor.execute(sql.FIND_PAYMENT, (reader_id, payment_id))
        previous = cursor.fetchone()
        if previous:
            if previous['amount_cents'] != amount_cents:
                raise HTTPException(409, 'This payment reference was already used for a different amount.')
        else:
            if reader_fines(reader_id, cursor)['fine_balance_cents'] != amount_cents:
                raise HTTPException(409, 'Your balance changed. Close this form and try again.')
            cursor.execute(sql.INSERT_PAYMENT, (reader_id, payment_id, amount_cents))
        balance = reader_fines(reader_id, cursor)
        connection.commit()
        return {**balance, 'payment_id': payment_id, 'paid_cents': amount_cents, 'demo': True}


def initialize_fine_payments():
    try:
        with database() as (_, cursor):
            cursor.execute(sql.CHECK_PAYMENTS)
            cursor.fetchall()
        return
    except DatabaseError as error:
        if error.errno != 1146:
            raise
    migration = Path(__file__).resolve().parents[2] / 'database' / 'demo_fine_payments.sql'
    with database() as (connection, cursor):
        cursor.execute(migration.read_text(encoding='utf-8'))
        connection.commit()
