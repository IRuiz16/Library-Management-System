from fastapi import FastAPI, BaseModel
from services.member_service import current_loans, member_history

app = FastAPI()

"""
This is used to confirm datatypes
will used to validate if registering a 
new account has the required data
"""
class Item(BaseModel):
    name: str
    price: float
    is_offer: bool | None = None


@app.get('/loans/{loans}')
def get_loans(loans : list):
    curr_loans = current_loans()
    return{'loans' : curr_loans}

@app.get('history/{books}')
def get_history(memberID : int):
    history = member_history()
    return {'memberID' : history}