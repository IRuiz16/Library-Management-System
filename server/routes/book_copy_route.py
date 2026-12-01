"""Physical inventory is managed separately from title metadata."""
from typing import Annotated, Literal
from fastapi import APIRouter, Depends, Path
from pydantic import BaseModel, ConfigDict, Field, model_validator

from controllers import book_copy_controller
from dependencies import check_librarian

router = APIRouter(prefix='/librarian/books', tags=['Book copies'], dependencies=[Depends(check_librarian)])
ISBN = Annotated[str, Path(pattern=r'^[0-9]{13}$')]
CopyID = Annotated[int, Path(gt=0)]


class CopyCreate(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    shelf_location: str = Field(min_length=1, max_length=30)
    copy_condition: Literal['GOOD', 'FAIR', 'REPAIR'] = 'GOOD'


class CopyUpdate(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    shelf_location: str | None = Field(default=None, min_length=1, max_length=30)
    copy_condition: Literal['GOOD', 'FAIR', 'REPAIR'] | None = None

    @model_validator(mode='after')
    def validate_changes(self):
        if not self.model_fields_set or any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError('Provide at least one non-null copy field to update.')
        return self


@router.get('/{isbn}/copies')
def list_copies(isbn: ISBN):
    return book_copy_controller.list_copies(isbn)


@router.post('/{isbn}/copies', status_code=201)
def add_copy(isbn: ISBN, data: CopyCreate):
    return book_copy_controller.add_copy(isbn, data)


@router.patch('/{isbn}/copies/{copy_id}')
def alter_copy(isbn: ISBN, copy_id: CopyID, data: CopyUpdate):
    return book_copy_controller.alter_copy(isbn, copy_id, data)


@router.delete('/{isbn}/copies/{copy_id}', status_code=204)
def delete_copy(isbn: ISBN, copy_id: CopyID):
    return book_copy_controller.delete_copy(isbn, copy_id)
