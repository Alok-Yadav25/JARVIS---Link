import secrets
import time
from dataclasses import dataclass

ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"


@dataclass
class Pair:
    laptop: str
    expires: float
    phone: str | None = None


class Pairing:
    def __init__(self):
        self.codes = {}

    def clean(self):
        now = time.monotonic()
        self.codes = {c: p for c, p in self.codes.items() if p.expires > now}

    def create(self, laptop):
        self.clean()
        self.codes = {c: p for c, p in self.codes.items() if p.laptop != laptop}
        if len(self.codes) >= 1000:
            raise ValueError("Pairing service is busy")
        while True:
            code = "".join(secrets.choice(ALPHABET) for _ in range(6))
            if code not in self.codes:
                break
        self.codes[code] = Pair(laptop, time.monotonic() + 120)
        return code

    def join(self, code, phone):
        self.clean()
        pair = self.codes.get(code)
        if not pair or pair.phone:
            raise ValueError("Code expired, invalid, or already claimed")
        pair.phone = phone
        return pair
