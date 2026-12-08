"""Reader-owned holds and their history, separate from physical-copy loans."""
from fastapi import APIRouter, Depends, Path
from pydantic import BaseModel, ConfigDict, Field

from controllers import hold_controller
from routes.auth_route import signed_in_reader

router = APIRouter(prefix='/readers/me/holds', tags=['Book holds'])


class HoldInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    ISBN: str = Field(pattern=r'^[0-9]{13}$')


@router.get('')
def list_holds(include_history: bool = False, reader=Depends(signed_in_reader)):
    return hold_controller.list_holds(reader['reader_id'], include_history)


@router.post('', status_code=201)
def place_hold(data: HoldInput, reader=Depends(signed_in_reader)):
    return hold_controller.place_hold(reader['reader_id'], data)


@router.delete('/{hold_id}', status_code=204)
def cancel_hold(hold_id: int = Path(gt=0), reader=Depends(signed_in_reader)):
    return hold_controller.cancel_hold(reader['reader_id'], hold_id)
