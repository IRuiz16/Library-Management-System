from fastapi import APIRouter, Query
from controllers.book_controller import search_results

router = APIRouter(prefix='/books', tags=['Books'])

@router.get('')
def catalog(search: str | None = Query(default=None)):
    return search_results(search)


@router.get('/search/{search_term}')
def books(search_term: str):
    return search_results(search_term)
