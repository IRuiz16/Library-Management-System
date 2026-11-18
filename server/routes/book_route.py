from fastapi import APIRouter
from controllers.book_controller import get_books

router = APIRouter()

@router.get("/books")
def books():
    return get_books()