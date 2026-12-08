
from fastapi import APIRouter, Request, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from controllers import librarian_controller
from dependencies import check_librarian

router = APIRouter(prefix="/librarian", tags=["Librarian"])

class LoginRequest(BaseModel):
    identifier: str | None = None
    login_id: int | None = None
    password: str


class StaffCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("Enter the staff member's full name.")
        return value

    @field_validator("email")
    @classmethod
    def clean_email(cls, value):
        value = value.strip().lower()
        if not value or "@" not in value:
            raise ValueError("Enter a valid staff email address.")
        return value


@router.post("/login")
def librarian_login(data: LoginRequest, request: Request):
    identifier = data.identifier.strip() if data.identifier else (
        str(data.login_id) if data.login_id is not None else ""
    )
    if not identifier:
        raise HTTPException(status_code=422, detail="Enter your librarian ID or email.")

    librarian = librarian_controller.login(identifier, data.password)

    if not librarian:
        raise HTTPException(status_code=401, detail="Invalid librarian ID/email or password")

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


@router.post("/staff", status_code=201)
def create_staff(data: StaffCreateRequest, request: Request):
    check_librarian(request)
    try:
        return librarian_controller.create_staff(
            data.name,
            data.email,
            data.password
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error)) from None

@router.get("/reports/staff-activity")
def staff_activity(request: Request):
    check_librarian(request)
    return librarian_controller.get_staff_activity()

class CheckoutRequest(BaseModel):
    reader_id: int
    copy_id: int


@router.post("/loans/checkout")
def checkout_book(data: CheckoutRequest, request: Request):
    check_librarian(request)

    staff_id = request.session["librarian_staff_id"]

    try:
        return librarian_controller.checkout_book(
            data.reader_id,
            data.copy_id,
            staff_id
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/loans/{reserve_id}/return")
def return_book(reserve_id: int, request: Request):
    check_librarian(request)

    try:
        return librarian_controller.return_book(reserve_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get("/copies/available")
def available_copies(request: Request, ISBN: str):
    check_librarian(request)
    return librarian_controller.get_available_copies(ISBN)


@router.get("/holds/active")
def active_holds(request: Request, q: str = Query(default="")):
    check_librarian(request)
    return librarian_controller.search_active_holds(q.strip())
