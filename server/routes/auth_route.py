"""HTTP validation, cookies, and protected reader endpoints."""
import os
import re

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from services import auth_service
from services.fine_service import reader_fines

router = APIRouter()
COOKIE_NAME = 'chapter_session'


class LoginInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=1, max_length=128)

    @field_validator('email')
    @classmethod
    def clean_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value):
            raise ValueError('Enter a valid email address.')
        return value


class RegisterInput(LoginInput):
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=80)
    phone_no: str | None = Field(default=None, max_length=25)
    address: str | None = Field(default=None, max_length=160)

    @field_validator('name')
    @classmethod
    def clean_name(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Enter your full name.')
        return value

    @field_validator('phone_no', 'address')
    @classmethod
    def clean_optional(cls, value):
        return (value.strip() or None) if value is not None else None


def set_session(response: Response, token: str):
    response.set_cookie(COOKIE_NAME, token, max_age=auth_service.SESSION_SECONDS,
                        httponly=True, secure=os.getenv('COOKIE_SECURE', 'false').lower() == 'true',
                        samesite='lax', path='/api')
    response.headers['Cache-Control'] = 'no-store'


def signed_in_reader(request: Request):
    return auth_service.current_reader(request.cookies.get(COOKIE_NAME))


@router.post('/auth/register', status_code=201)
def register(data: RegisterInput, request: Request, response: Response):
    token = auth_service.register_reader(data, request.cookies.get(COOKIE_NAME))
    set_session(response, token)
    return {'message': 'Your library account has been created.'}


@router.post('/auth/login', status_code=204)
def login(data: LoginInput, request: Request, response: Response):
    token = auth_service.login_reader(data.email, data.password, request.cookies.get(COOKIE_NAME))
    set_session(response, token)


@router.post('/auth/logout', status_code=204)
def logout(request: Request, response: Response):
    auth_service.logout_reader(request.cookies.get(COOKIE_NAME))
    response.delete_cookie(COOKIE_NAME, path='/api', httponly=True, samesite='lax',
                           secure=os.getenv('COOKIE_SECURE', 'false').lower() == 'true')
    response.headers['Cache-Control'] = 'no-store'


@router.get('/readers/me')
def get_profile(reader=Depends(signed_in_reader)):
    return {**reader, **reader_fines(reader['reader_id'])}


@router.get('/readers/me/loans')
def get_loans(reader=Depends(signed_in_reader)):
    return auth_service.reader_loans(reader['reader_id'])
