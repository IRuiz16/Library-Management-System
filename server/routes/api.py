"""Register feature routers here so they share the application's /api prefix.
"""
from fastapi import APIRouter

from routes.auth_route import router as auth_router
from routes.book_route import generic_router as book_router
from routes.book_route import librarian_router as librarian_book_router
from routes.librarian_route import router as librarian_router
from routes.book_copy_route import router as book_copy_router
from routes.hold_route import router as hold_router
from routes.fine_route import router as fine_router

router = APIRouter(prefix='/api')
router.include_router(auth_router, tags=['Accounts'])
router.include_router(book_router)
router.include_router(librarian_router)
router.include_router(librarian_book_router)
router.include_router(book_copy_router)
router.include_router(hold_router)
router.include_router(fine_router)
