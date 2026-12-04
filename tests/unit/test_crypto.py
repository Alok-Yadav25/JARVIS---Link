import os
import time

import pytest
from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric import ec
from jarvis.crypto import Identity, Session, b64, derive, public_bytes, sas


def sessions():
    phone, laptop = Identity(role="phone"), Identity()
    a, b = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(ec.SECP256R1())
    hello = phone.control("session.hello", laptop.id, eph=b64(public_bytes(a.public_key())), nonce=b64(os.urandom(32)))
    accept = laptop.control(
        "session.accept", phone.id, sid=hello["id"], eph=b64(public_bytes(b.public_key())), nonce=b64(os.urandom(32))
    )
    ka, kb = derive(a, accept["eph"], hello, accept), derive(b, hello["eph"], hello, accept)
    assert ka == kb
    return Session(phone, laptop.id, laptop.pub, hello["id"], ka, True), Session(
        laptop, phone.id, phone.pub, hello["id"], kb
    )


def test_directional_roundtrip_and_raw_signature():
    a, b = sessions()
    msg = a.seal({"type": "cmd.request", "text": "आवाज़ बढ़ाओ"})
    assert len(__import__("base64").b64decode(msg["sig"])) == 64
    assert b.open(msg)["text"] == "आवाज़ बढ़ाओ"
    assert a.open(b.seal({"ok": True})) == {"ok": True}


def test_replay_rejected():
    a, b = sessions()
    packet = a.seal({"hello": "world"})
    b.open(packet)
    with pytest.raises(ValueError, match="Replay"):
        b.open(packet)


def test_forgery_does_not_consume_sequence():
    a, b = sessions()
    packet = a.seal({"ok": True})
    bad = {**packet, "ct": b64(b"forged ciphertext")}
    with pytest.raises(InvalidSignature):
        b.open(bad)
    assert b.open(packet)["ok"]


def test_wrong_direction_and_recipient():
    a, b = sessions()
    with pytest.raises(ValueError):
        a.open(a.seal({"hello": 1}))
    packet = a.seal({"hello": 2})
    packet["to"] = "lp_other"
    with pytest.raises(ValueError):
        b.open(packet)


def test_expired_and_future_packet():
    a, b = sessions()
    for ts in (int(time.time()) - 61, int(time.time()) + 61):
        packet = a.seal({"hello": 1})
        packet = a.identity.sign({**packet, "ts": ts})
        with pytest.raises(ValueError, match="timestamp"):
            b.open(packet)


def test_sas_order_independent_code_bound():
    a, b = Identity(), Identity()
    assert sas(a.pub, b.pub, "ABC234") == sas(b.pub, a.pub, "ABC234")
    assert len(sas(a.pub, b.pub, "ABC234")) == 4


def test_der_not_accepted_as_raw():
    a, b = sessions()
    packet = a.seal({"hi": 1})
    packet["sig"] = b64(b"not a p1363 signature")
    with pytest.raises(ValueError):
        b.open(packet)
