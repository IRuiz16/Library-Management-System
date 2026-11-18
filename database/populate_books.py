import requests
import os
import mysql.connector
import sys

url = "https://openlibrary.org/search.json?q=test"

def require_env(name):
    """Credentials come only from the environment, so they never end up in your code or in Git."""
    value = os.environ.get(name)
    if not value:
        sys.exit(f"Missing environment variable {name}. Set DB_USER and DB_PASSWORD in this terminal "
                 "first (see Lab_Quiz_Instructions.pdf, section 2).")
    return value

def connect(autocommit=False):
    """Open a connection. Python drivers start with autocommit OFF."""
    conn = mysql.connector.connect(
        host=os.environ.get("DB_HOST", "localhost"),
        port=int(os.environ.get("DB_PORT", "3306")),
        user=require_env("DB_USER"),
        password=require_env("DB_PASSWORD"),
        database="txlab_db")
    conn.autocommit = autocommit
    return conn

def get_books(title, limit=10):
    pass

def validate_books():
    pass

def transform_books(books):
    pass

def insert_books(conn, books):
    pass

def insert_wrote():
    pass

def  insert_publisher():
    pass

def insert_authors():
    pass

def insert_copies():
    pass

def populate_database():
    pass