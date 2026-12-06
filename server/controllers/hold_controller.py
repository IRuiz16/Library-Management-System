from services import hold_service


def list_holds(reader_id, include_history=False):
    return hold_service.list_holds(reader_id, include_history)


def place_hold(reader_id, data):
    return hold_service.place_hold(reader_id, data.ISBN)


def cancel_hold(reader_id, hold_id):
    return hold_service.cancel_hold(reader_id, hold_id)
