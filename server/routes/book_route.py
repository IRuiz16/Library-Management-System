"""Shared book retrieval and librarian-only book management."""
from fastapi import APIRouter, Depends, Path, Query
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from controllers import book_controller
from dependencies import check_librarian

generic_router = APIRouter(prefix="/books", tags=["Books"])
librarian_router = APIRouter(
    prefix='/librarian/books',
    tags=['Book management'],
    dependencies=[Depends(check_librarian)],
)

class Book(BaseModel):
    model_config = ConfigDict(extra='forbid')

    ISBN: str = Field(pattern=r'^[0-9]{13}$')
    auth_id: int = Field(gt=0)
    title: str = Field(min_length=1, max_length=150)
    genre: str = Field(min_length=1, max_length=45)
    summary: str | None = Field(default=None, max_length=500)
    publisher_id: int = Field(gt=0)
    publication_year: int = Field(ge=1, le=32767)
    shelf_location: str = Field(default='New arrivals', min_length=1, max_length=30)

    @field_validator('title', 'genre', 'shelf_location', mode='before')
    @classmethod
    def strip_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class BookUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid')

    auth_id: int | None = Field(default=None, gt=0)
    title: str | None = Field(default=None, min_length=1, max_length=150)
    genre: str | None = Field(default=None, min_length=1, max_length=45)
    summary: str | None = Field(default=None, max_length=500)
    publisher_id: int | None = Field(default=None, gt=0)
    publication_year: int | None = Field(default=None, ge=1, le=32767)

    @field_validator('title', 'genre', mode='before')
    @classmethod
    def strip_text(cls, value):
        return value.strip() if isinstance(value, str) else value

    @model_validator(mode='after')
    def validate_changes(self):
        if not self.model_fields_set:
            raise ValueError('Provide at least one field to update.')
        for field in self.model_fields_set:
            if field != 'summary' and getattr(self, field) is None:
                raise ValueError(f'{field} cannot be null.')
        return self

@generic_router.get("")
def catalog(search: str | None = Query(default=None)):
    """Return the catalog, optionally filtered by title, author, or ISBN."""
    return book_controller.search_results(search)

@generic_router.get("/search/{search_term}")
def books(search_term : str):
    return book_controller.search_results(search_term)


@generic_router.get('/{isbn}')
def book_details(isbn: str = Path(pattern=r'^[0-9]{13}$')):
    return book_controller.get_book(isbn)


@librarian_router.get('/options')
def book_options():
    return book_controller.book_options()

@librarian_router.post("", status_code=201)
def add_books(book_info: Book):
    """Adds a new book to the database
        only the librarian can add a new book"""
    return book_controller.add_books(book_info)

@librarian_router.patch("/{isbn}")
def alter_book(book_info: BookUpdate, isbn: str = Path(pattern=r'^[0-9]{13}$')):
    """Update supplied metadata fields without changing the book's ISBN."""
    return book_controller.alter_book(isbn, book_info)

@librarian_router.delete("/{isbn}", status_code=204)
def delete_book(isbn: str = Path(pattern=r'^[0-9]{13}$')):
    """Delete an unreferenced title while preserving inventory and loan history."""
    return book_controller.delete_book(isbn)
