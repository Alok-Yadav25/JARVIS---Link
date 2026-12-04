"""Wire crypto: WebCrypto-compatible P-256/P1363 and directional AES-GCM."""

import base64
import hashlib
import json
import os
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.hkdf import HKDF


def canonical(obj: dict) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def b64(data: bytes) -> str:
    return base64.b64encode(data).decode()


def unb64(data: str) -> bytes:
    return base64.b64decode(data, validate=True)


def public_bytes(key) -> bytes:
    return key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def device_id(pub: str, role: str) -> str:
    digest = base64.b32encode(hashlib.sha256(unb64(pub)).digest()).decode().lower()[:10]
    return f"{'lp' if role == 'laptop' else 'ph'}_{digest}"


def verify(pub: str, message: dict) -> None:
    signature = unb64(message["sig"])
    if len(signature) != 64:
        raise ValueError("Expected P1363 signature")
    r, s = int.from_bytes(signature[:32], "big"), int.from_bytes(signature[32:], "big")
    unsigned = {k: v for k, v in message.items() if k != "sig"}
    key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), unb64(pub))
    key.verify(encode_dss_signature(r, s), canonical(unsigned), ec.ECDSA(hashes.SHA256()))


def fresh(message: dict) -> None:
    if type(message.get("ts")) is not int or abs(time.time() - message["ts"]) > 60:
        raise ValueError("Message timestamp outside 60 second window")


class Identity:
    def __init__(self, key=None, role="laptop"):
        self.key = key or ec.generate_private_key(ec.SECP256R1())
        self.pub = b64(public_bytes(self.key.public_key()))
        self.id = device_id(self.pub, role)

    @classmethod
    def load(cls, path: Path):
        if path.exists():
            key = serialization.load_pem_private_key(path.read_bytes(), password=None)
            return cls(key)
        obj = cls()
        path.parent.mkdir(parents=True, exist_ok=True)
        with path.open("xb") as f:
            os.chmod(path, 0o600)
            f.write(
                obj.key.private_bytes(
                    serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
                )
            )
        return obj

    def sign(self, obj: dict) -> dict:
        unsigned = {k: v for k, v in obj.items() if k != "sig"}
        der = self.key.sign(canonical(unsigned), ec.ECDSA(hashes.SHA256()))
        r, s = decode_dss_signature(der)
        return {**unsigned, "sig": b64(r.to_bytes(32, "big") + s.to_bytes(32, "big"))}

    def control(self, kind: str, to="", **fields):
        return self.sign(
            {"v": 1, "type": kind, "from": self.id, "to": to, "id": str(uuid.uuid4()), "ts": int(time.time()), **fields}
        )


def sas(pub1: str, pub2: str, code: str) -> str:
    digest = hashlib.sha256(canonical({"code": code, "keys": sorted([pub1, pub2])})).digest()
    return f"{int.from_bytes(digest[:4], 'big') % 10000:04d}"


def derive(ephemeral, peer: str, hello: dict, accept: dict) -> bytes:
    key = ec.EllipticCurvePublicKey.from_encoded_point(ec.SECP256R1(), unb64(peer))
    salt = hashlib.sha256(
        canonical(
            {
                "hello": hello["nonce"],
                "accept": accept["nonce"],
                "sid": hello["id"],
                "phone": hello["from"],
                "laptop": accept["from"],
            }
        )
    ).digest()
    return HKDF(algorithm=hashes.SHA256(), length=64, salt=salt, info=b"jarvis-link/session/v1").derive(
        ephemeral.exchange(ec.ECDH(), key)
    )


@dataclass
class Session:
    identity: Identity
    peer_id: str
    peer_pub: str
    sid: str
    keys: bytes
    phone: bool = False
    sent: int = 0
    received: int = 0

    def seal(self, payload: dict) -> dict:
        self.sent += 1
        header = {
            "v": 1,
            "id": str(uuid.uuid4()),
            "from": self.identity.id,
            "to": self.peer_id,
            "sid": self.sid,
            "seq": self.sent,
            "ts": int(time.time()),
            "nonce": b64(os.urandom(12)),
        }
        key = self.keys[:32] if self.phone else self.keys[32:]
        ct = AESGCM(key).encrypt(unb64(header["nonce"]), canonical(payload), canonical(header))
        return self.identity.sign({**header, "ct": b64(ct)})

    def open(self, packet: dict) -> dict:
        fresh(packet)
        if (
            packet.get("v") != 1
            or packet.get("sid") != self.sid
            or packet.get("from") != self.peer_id
            or packet.get("to") != self.identity.id
        ):
            raise ValueError("Session identity mismatch")
        if type(packet.get("seq")) is not int or packet["seq"] <= self.received or packet["seq"] > 2**53 - 1:
            raise ValueError("Replay rejected")
        if len(unb64(packet["nonce"])) != 12:
            raise ValueError("AES-GCM nonce must be 12 bytes")
        verify(self.peer_pub, packet)
        header = {k: v for k, v in packet.items() if k not in ("ct", "sig")}
        key = self.keys[32:] if self.phone else self.keys[:32]
        clear = AESGCM(key).decrypt(unb64(packet["nonce"]), unb64(packet["ct"]), canonical(header))
        value = json.loads(clear)
        if not isinstance(value, dict):
            raise ValueError("Expected object payload")
        self.received = packet["seq"]
        return value
