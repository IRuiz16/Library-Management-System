"""Authentication checks shared by feature routers."""
from fastapi import HTTPException, Request


def check_librarian(request: Request):
    if 'librarian_login_id' not in request.session:
        raise HTTPException(status_code=401, detail='Librarian login required')
