
from services import librarian_service

def login(identifier, password):
    return librarian_service.authenticate_librarian(identifier, password)

def get_dashboard():
    return {
        "stats": librarian_service.get_dashboard_stats(),
        "catalog": librarian_service.get_catalog(),
        "loans": librarian_service.get_all_loans(),
        "readers": librarian_service.get_librarian_members()
    }

def search_catalog(query):
    return librarian_service.search_catalog(query)

def search_loans(query):
    return librarian_service.search_loans(query)

def search_members(query):
    return librarian_service.search_members(query)

def get_overdue():
    return librarian_service.get_overdue_loans()

def get_most_borrowed():
    return librarian_service.get_most_borrowed_books()

def get_popular_genres():
    return librarian_service.get_popular_genres()

def get_reader_report():
    return librarian_service.get_reader_borrowing_report()

def get_inspection():
    return librarian_service.get_books_needing_inspection()

def get_staff():
    return librarian_service.get_all_staff()

def create_staff(name, email, password):
    return librarian_service.create_staff(name, email, password)

def get_staff_activity():
    return librarian_service.get_staff_audit()

def checkout_book(reader_id, copy_id, staff_id):
    return librarian_service.checkout_book(reader_id, copy_id, staff_id)


def return_book(loan_id):
    return librarian_service.return_book(loan_id)


def get_available_copies(ISBN):
    return librarian_service.get_available_copies(ISBN)


def search_active_holds(query):
    return librarian_service.search_active_holds(query)
