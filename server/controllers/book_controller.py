from services.book_service import search_books

def search_results(search_term: str | None = None):
    return search_books(search_term)
