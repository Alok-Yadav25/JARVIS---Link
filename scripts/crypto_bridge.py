"""Test bridge only: public, deterministic keys MUST NEVER be used for real pairing."""

import json
import sys

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from jarvis.crypto import Identity, Session, b64, derive, public_bytes, sas, verify

phone = Identity(ec.derive_private_key(1, ec.SECP256R1()), "phone")
laptop = Identity(ec.derive_private_key(2, ec.SECP256R1()))
keys = bytes(range(64))
request = json.load(sys.stdin)
if request["action"] == "fixtures":
    key = phone.key.private_bytes(
        serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    )
    session = Session(laptop, phone.id, phone.pub, "interop-test", keys)
    msg = laptop.control("interop", phone.id, text="नमस्ते / hello")
    hello = phone.control("session.hello", laptop.id, nonce=b64(bytes(range(32))))
    laptop_eph = ec.derive_private_key(4, ec.SECP256R1())
    accept = laptop.control(
        "session.accept",
        phone.id,
        sid=hello["id"],
        nonce=b64(bytes(range(32, 64))),
        eph=b64(public_bytes(laptop_eph.public_key())),
    )
    data = {
        "phone_pkcs8": b64(key),
        "phone_pub": phone.pub,
        "phone_id": phone.id,
        "laptop_pub": laptop.pub,
        "laptop_id": laptop.id,
        "keys": b64(keys),
        "signed": msg,
        "hello": hello,
        "accept": accept,
        "packet": session.seal({"type": "cmd.result", "text": "हैलो from Python"}),
        "sas": sas(phone.pub, laptop.pub, "ABC234"),
    }
    print(json.dumps(data, ensure_ascii=False))
elif request["action"] == "check":
    verify(phone.pub, request["signed"])
    session = Session(laptop, phone.id, phone.pub, "interop-test", keys)
    clear = session.open(request["packet"])
    hello, accept = request["hello"], request["accept"]
    computed = derive(ec.derive_private_key(4, ec.SECP256R1()), hello["eph"], hello, accept)
    assert b64(computed) == request["derived"]
    print(json.dumps({"ok": True, "clear": clear}))
