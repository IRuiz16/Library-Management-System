from fastapi import FastAPI, BaseModel
from services.book_service import search_books

app = FastAPI()

"""
This is used to confirm datatypes
"""
class Item(BaseModel):
    name: str
    price: float
    is_offer: bool | None = None

"""
Will get all books that match on the name
"""
@app.get("/searchresutls/{book_name}")
def search_results(book_name: str):
    books = search_books(book_name) # would be a funciton in services
    return {"book_name" : books}