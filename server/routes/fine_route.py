"""Simulated fine payments; real payment details are never accepted."""
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field

from routes.auth_route import signed_in_reader
from services.fine_service import pay_demo_fines

router = APIRouter(prefix='/readers/me/fines', tags=['Reader fines'])


class DemoPaymentInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    amount_cents: int = Field(strict=True, gt=0)
    payment_id: UUID


@router.post('/demo-payment')
def demo_payment(data: DemoPaymentInput, reader=Depends(signed_in_reader)):
    return pay_demo_fines(reader['reader_id'], data.amount_cents, str(data.payment_id))
