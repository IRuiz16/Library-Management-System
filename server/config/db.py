import os
from pathlib import Path
import mysql.connector
from dotenv import load_dotenv
from contextlib import contextmanager

load_dotenv(Path(__file__).resolve().parents[1] / '.env')

def connect_db():
    conn = mysql.connector.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "3306")),
        user=os.getenv("DB_USER"),
        password=os.getenv("DB_PASSWORD"),
        database=os.getenv("DB_NAME", "library_management"),
        connection_timeout=5,
    )

    return conn

@contextmanager
def database():
    """Open a connection, undo failed transactions, and always close it."""
    connection = connect_db()
    cursor = None
    try:
        cursor = connection.cursor(dictionary=True)
        yield connection, cursor
    except Exception:
        connection.rollback()
        raise
    finally:
        if cursor is not None:
            cursor.close()
        connection.close()