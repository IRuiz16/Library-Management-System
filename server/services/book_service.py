
from services.auth_service import database
from queries import book_queries as sql


def search_books(search_term: str | None = None):
    term = (search_term or '').strip()
    with database() as (_, cursor):
        if term:
            pattern = '%' + term.replace('!', '!!').replace('%', '!%').replace('_', '!_') + '%'
            cursor.execute(sql.SEARCH_BOOKS, (term, pattern, pattern))
        else:
            cursor.execute(sql.CATALOG_BOOKS)
        return cursor.fetchall()
