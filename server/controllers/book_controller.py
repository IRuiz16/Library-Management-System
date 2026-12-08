from services import book_service

def search_results(search_term: str | None = None):
    """Keep book handling independent of the application's route registration."""
    return book_service.search_books(search_term)

def add_books(book_info):
    return book_service.add_books(book_info)


def get_book(isbn):
    return book_service.get_book(isbn)


def book_options():
    return book_service.book_options()

def alter_book(isbn, book_info):
    return book_service.alter_book(isbn, book_info.model_dump(exclude_unset=True))

def delete_book(isbn):
    return book_service.delete_book(isbn)
