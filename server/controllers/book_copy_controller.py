from services import book_copy_service


def list_copies(isbn):
    return book_copy_service.list_copies(isbn)


def add_copy(isbn, data):
    return book_copy_service.add_copy(isbn, data.model_dump())


def alter_copy(isbn, copy_id, data):
    return book_copy_service.alter_copy(isbn, copy_id, data.model_dump(exclude_unset=True))


def delete_copy(isbn, copy_id):
    return book_copy_service.delete_copy(isbn, copy_id)
