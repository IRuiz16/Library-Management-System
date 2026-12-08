"""Run: uv run --project server uvicorn src.main:app --app-dir server --reload"""
from contextlib import asynccontextmanager
import logging
import os
import secrets

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from mysql.connector import Error as DatabaseError
from starlette.middleware.sessions import SessionMiddleware

from config.db import connect_db  # Loads server/.env before reading settings.
from routes.api import router as api_router
from services.auth_service import initialize_sessions
from services.hold_service import initialize_holds
from services.fine_service import initialize_fine_payments

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app):
    initialize_sessions()
    initialize_holds()
    initialize_fine_payments()
    yield


app = FastAPI(title='Chapter Library API', lifespan=lifespan)
allowed_origins = [origin.strip().rstrip('/') for origin in os.getenv(
    'FRONTEND_ORIGINS', 'http://localhost:5173,http://127.0.0.1:5173',
).split(',') if origin.strip()]
app.add_middleware(CORSMiddleware, allow_origins=allowed_origins, allow_credentials=True,
                   allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
                   allow_headers=['Content-Type', 'Authorization'])


@app.middleware('http')
async def protect_browser_requests(request: Request, call_next):
    # CORS alone doesn't block cross-site form POSTs. Validate Origin too.
    origin = request.headers.get('origin')
    if request.method not in ('GET', 'HEAD', 'OPTIONS') and origin and origin not in allowed_origins:
        return JSONResponse(status_code=403, content={'detail': 'This browser origin is not allowed.'})
    if request.method not in ('GET', 'HEAD', 'OPTIONS') and request.headers.get('sec-fetch-site') == 'cross-site':
        return JSONResponse(status_code=403, content={'detail': 'Cross-site requests are not allowed.'})
    response = await call_next(request)
    if request.url.path.startswith('/api/auth/') or request.url.path.startswith('/api/readers/me') or request.url.path.startswith('/api/librarian/'):
        response.headers['Cache-Control'] = 'no-store'
    return response


@app.exception_handler(DatabaseError)
async def database_error(request: Request, error: DatabaseError):
    logger.error('MySQL request failed (code %s)', error.errno)
    return JSONResponse(status_code=503, content={'detail': 'The library database is unavailable. Please try again later.'})


app.add_middleware(SessionMiddleware,
                   secret_key=os.getenv('SESSION_SECRET') or secrets.token_urlsafe(32),
                   session_cookie='librarian_session', path='/api',
                   https_only=os.getenv('COOKIE_SECURE', 'false').lower() == 'true')

app.include_router(api_router)


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, error: RequestValidationError):
    # Default validation errors include the submitted input, possibly a password.
    return JSONResponse(status_code=422, content={'detail': [
        {'loc': list(item['loc']), 'msg': item['msg'], 'type': item['type']}
        for item in error.errors()
    ]})


@app.get('/api/health')
def health():
    connection = connect_db()
    try:
        connection.ping()
    finally:
        connection.close()
    return {'status': 'ok'}
