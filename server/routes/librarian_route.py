
from fastapi import APIRouter, Request, HTTPException, Query
from pydantic import BaseModel
from controllers import librarian_controller

router = APIRouter(prefix="/librarian", tags=["Librarian"])

class LoginRequest(BaseModel):
    login_id: int
    password: str

def check_librarian(request: Request):
    if "librarian_login_id" not in request.session:
        raise HTTPException(status_code=401, detail="Librarian login required")

@router.post("/login")
def librarian_login(data: LoginRequest, request: Request):
    librarian = librarian_controller.login(data.login_id, data.password)

    if not librarian:
        raise HTTPException(status_code=401, detail="Invalid librarian ID or password")

    request.session["librarian_login_id"] = librarian["login_id"]
    request.session["librarian_staff_id"] = librarian["staff_id"]
    request.session["librarian_name"] = librarian["name"]

    return {"message": "Login successful", "librarian": librarian}

@router.post("/logout")
def librarian_logout(request: Request):
    request.session.clear()
    return {"message": "Logged out successfully"}

@router.get("/dashboard")
def librarian_dashboard(request: Request):
    check_librarian(request)
    data = librarian_controller.get_dashboard()

    data["librarian"] = {
        "login_id": request.session["librarian_login_id"],
        "name": request.session.get("librarian_name", "Librarian"),
        "role": "Librarian",
        "branch": "Main Library"
    }

    return data

@router.get("/search/catalog")
def search_catalog(request: Request, q: str = Query(default="")):
    check_librarian(request)
    return librarian_controller.search_catalog(q.strip())

@router.get("/search/loans")
def search_loans(request: Request, q: str = Query(default="")):
    check_librarian(request)
    return librarian_controller.search_loans(q.strip())

@router.get("/search/members")
def search_members(request: Request, q: str = Query(default="")):
    check_librarian(request)
    return librarian_controller.search_members(q.strip())

@router.get("/overdue")
def overdue_loans(request: Request):
    check_librarian(request)
    return librarian_controller.get_overdue()

@router.get("/reports/most-borrowed")
def most_borrowed(request: Request):
    check_librarian(request)
    return librarian_controller.get_most_borrowed()

@router.get("/reports/genres")
def popular_genres(request: Request):
    check_librarian(request)
    return librarian_controller.get_popular_genres()

@router.get("/reports/readers")
def reader_report(request: Request):
    check_librarian(request)
    return librarian_controller.get_reader_report()

@router.get("/inspection")
def books_for_inspection(request: Request):
    check_librarian(request)
    return librarian_controller.get_inspection()

@router.get("/staff")
def staff_list(request: Request):
    check_librarian(request)
    return librarian_controller.get_staff()

@router.get("/reports/staff-activity")
def staff_activity(request: Request):
    check_librarian(request)
    return librarian_controller.get_staff_activity()