"""Two operations: make a password hash, or check an entered password."""
import hashlib
import hmac
import re
import secrets


def hash_password(password: str, salt: bytes | None = None) -> str:
    # New accounts get a random salt. Verification reuses the stored salt.
    if salt is None:
        salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode('utf-8'), salt=salt, n=32768, r=8, p=1,
                            maxmem=64 * 1024 * 1024, dklen=32)
    return f'scrypt${salt.hex()}${digest.hex()}'


def verify_password(password: str, stored: str) -> bool:
    # Keep existing SHA2 seed accounts usable; login upgrades them to scrypt.
    if re.fullmatch(r'[0-9a-fA-F]{64}', stored):
        return hmac.compare_digest(hashlib.sha256(password.encode('utf-8')).hexdigest(), stored.lower())

    if not re.fullmatch(r'scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}', stored):
        return False

    salt = bytes.fromhex(stored.split('$')[1])
    entered_hash = hash_password(password, salt)
    return hmac.compare_digest(entered_hash, stored)
