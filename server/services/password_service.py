"""Password hashing and compatibility with the original SQL demo accounts."""
import hashlib
import hmac
import re
import secrets


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode('utf-8'), salt=salt, n=32768, r=8, p=1,
                            maxmem=64 * 1024 * 1024, dklen=32)
    return f'scrypt${salt.hex()}${digest.hex()}'


def verify_password(password: str, stored: str) -> bool:
    if stored.startswith('scrypt$'):
        try:
            _, salt, expected = stored.split('$')
            if len(salt) != 32 or len(expected) != 64:
                return False
            actual = hashlib.scrypt(password.encode('utf-8'), salt=bytes.fromhex(salt),
                                    n=32768, r=8, p=1, maxmem=64 * 1024 * 1024, dklen=32)
            return hmac.compare_digest(actual.hex(), expected)
        except (ValueError, TypeError):
            return False
    # The existing SQL seed uses SHA2(password, 256). Upgrade after login.
    # Plaintext passwords are deliberately never accepted.
    if re.fullmatch(r'[0-9a-fA-F]{64}', stored):
        return hmac.compare_digest(hashlib.sha256(password.encode('utf-8')).hexdigest(), stored.lower())
    return False
